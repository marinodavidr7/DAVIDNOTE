import { supabaseRealtimeClient, isSupabaseConfigured } from '../lib/supabaseClient';

export interface PistolaScanPayload {
  scanId: string;
  code: string;
  cantidad: number;
  timestamp: number;
  deviceInfo?: string;
}

export interface PistolaScanAck {
  scanId: string;
  success: boolean;
  code: string;
  cantidad: number;
  productoNombre?: string;
  precioUnitario?: number;
  total?: number;
  mensaje?: string;
  contexto?: 'pos' | 'inventario' | 'desconocido';
}

export interface PistolaStatus {
  paired: boolean;
  pairingCode: string | null;
  role: 'receptor' | 'pistola' | 'none';
  connectedDevice?: string;
  currentContext?: 'pos' | 'inventario';
}

class PistolaRemoteService {
  private localChannel: BroadcastChannel | null = null;
  private supabaseChannel: any = null;
  private pairingCode: string | null = null;
  private role: 'receptor' | 'pistola' | 'none' = 'none';

  private onScanHandler: ((scan: PistolaScanPayload) => Promise<PistolaScanAck | void>) | null = null;
  private onAckHandler: ((ack: PistolaScanAck) => void) | null = null;
  private onStatusHandler: ((status: PistolaStatus) => void) | null = null;

  private connectedDeviceName: string = '';
  private currentContext: 'pos' | 'inventario' = 'pos';
  private handshakeTimer: any = null;
  private localPollTimer: any = null;
  private lastPollTime: number = 0;
  private processedMessageIds = new Set<string>();
  private isPaired: boolean = false;

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.localChannel = new BroadcastChannel('colmapp_pistola_bus');
        this.localChannel.onmessage = (e) => this.handleIncomingMessage(e.data);
      } catch {}
    }
  }

  private isDuplicate(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.processedMessageIds.has(msgId)) return true;
    this.processedMessageIds.add(msgId);
    if (this.processedMessageIds.size > 200) {
      const first = this.processedMessageIds.values().next().value;
      if (first) this.processedMessageIds.delete(first);
    }
    return false;
  }

  /**
   * Genera un código PIN de 4 dígitos fácil de leer para emparejar
   */
  public generatePairingCode(): string {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    return code;
  }

  /**
   * Inicializa la PC como "Receptor" de escaneos
   */
  public async initReceiver(
    code: string,
    onScan: (scan: PistolaScanPayload) => Promise<PistolaScanAck | void>,
    onStatus?: (status: PistolaStatus) => void
  ): Promise<void> {
    this.pairingCode = code;
    this.role = 'receptor';
    this.onScanHandler = onScan;
    this.onStatusHandler = onStatus || null;
    this.isPaired = false;

    this.setupChannels(code);
    this.notifyStatus(false);
  }

  /**
   * Conecta el Teléfono como "Pistola"
   */
  public async connectGun(
    code: string,
    onAck: (ack: PistolaScanAck) => void,
    onStatus?: (status: PistolaStatus) => void,
    deviceName = 'Teléfono Móvil'
  ): Promise<void> {
    this.pairingCode = code;
    this.role = 'pistola';
    this.onAckHandler = onAck;
    this.onStatusHandler = onStatus || null;
    this.connectedDeviceName = deviceName;
    this.isPaired = false;

    this.setupChannels(code);

    if (this.handshakeTimer) {
      clearInterval(this.handshakeTimer);
    }

    const sendHandshake = () => {
      this.sendBroadcast({
        type: 'handshake',
        pairingCode: code,
        deviceName,
        timestamp: Date.now(),
      });
    };

    // Enviar primer handshake de inmediato y reintentar periódicamente hasta conectar
    sendHandshake();
    let attempts = 0;
    this.handshakeTimer = setInterval(() => {
      attempts++;
      if (this.isPaired || this.role !== 'pistola' || attempts > 60) {
        clearInterval(this.handshakeTimer);
        this.handshakeTimer = null;
        return;
      }
      sendHandshake();
    }, 1000);

    this.notifyStatus(false);
  }

  /**
   * Actualiza el contexto actual de la PC (POS o Inventario) para avisarle al celular
   */
  public setReceiverContext(ctx: 'pos' | 'inventario') {
    this.currentContext = ctx;
    if (this.role === 'receptor' && this.pairingCode) {
      this.sendBroadcast({
        type: 'context_update',
        pairingCode: this.pairingCode,
        context: ctx,
      });
    }
  }

  public setContext(ctx: 'pos' | 'inventario') {
    this.setReceiverContext(ctx);
  }

  /**
   * La Pistola envía un disparo de código de barras
   */
  public async sendScan(code: string, cantidad = 1): Promise<string> {
    if (!this.pairingCode) {
      throw new Error('No hay sesión de pistola vinculada');
    }

    const scanId = 'scan_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const payload: PistolaScanPayload = {
      scanId,
      code: code.trim(),
      cantidad: Math.max(1, cantidad),
      timestamp: Date.now(),
      deviceInfo: this.connectedDeviceName,
    };

    this.sendBroadcast({
      type: 'scan_fired',
      pairingCode: this.pairingCode,
      payload,
    });

    return scanId;
  }

  /**
   * El Receptor envía la confirmación (Ack con producto, precio y estado)
   */
  public sendScanAck(ack: PistolaScanAck) {
    if (!this.pairingCode) return;
    this.sendBroadcast({
      type: 'scan_ack',
      pairingCode: this.pairingCode,
      ack,
    });
  }

  /**
   * Desconecta el canal
   */
  public disconnect() {
    if (this.handshakeTimer) {
      clearInterval(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    if (this.localPollTimer) {
      clearInterval(this.localPollTimer);
      this.localPollTimer = null;
    }
    if (this.pairingCode) {
      this.sendBroadcast({
        type: 'disconnect',
        pairingCode: this.pairingCode,
      });
    }
    if (this.supabaseChannel) {
      try {
        supabaseRealtimeClient.removeChannel(this.supabaseChannel);
      } catch {}
      this.supabaseChannel = null;
    }
    this.pairingCode = null;
    this.role = 'none';
    this.isPaired = false;
    this.notifyStatus(false);
  }

  private setupChannels(code: string) {
    const channelName = `pistola_room_${code}`;

    // 1. Canal Supabase Realtime anónimo (inmune a JWTs de usuario expirados)
    if (isSupabaseConfigured) {
      if (this.supabaseChannel) {
        try {
          supabaseRealtimeClient.removeChannel(this.supabaseChannel);
        } catch {}
      }
      try {
        this.supabaseChannel = supabaseRealtimeClient.channel(channelName, {
          config: { broadcast: { self: false } },
        });

        this.supabaseChannel
          .on('broadcast', { event: 'pistola_msg' }, (payload: any) => {
            if (payload?.payload) {
              this.handleIncomingMessage(payload.payload);
            }
          })
          .subscribe((status: string) => {
            if (status === 'SUBSCRIBED' && this.role === 'pistola' && this.pairingCode) {
              this.sendBroadcast({
                type: 'handshake',
                pairingCode: this.pairingCode,
                deviceName: this.connectedDeviceName,
                timestamp: Date.now(),
              });
            }
          });
      } catch (err) {
        console.warn('No se pudo abrir canal Realtime de Supabase para Pistola:', err);
      }
    }

    // 2. Puente local de ultra baja latencia vía Wi-Fi (/api/pistola)
    if (this.localPollTimer) {
      clearInterval(this.localPollTimer);
    }
    this.lastPollTime = Date.now() - 5000;
    this.localPollTimer = setInterval(async () => {
      if (!this.pairingCode) return;
      try {
        const res = await fetch(`/api/pistola/poll?code=${encodeURIComponent(code)}&since=${this.lastPollTime}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.now) this.lastPollTime = json.now;
          if (Array.isArray(json?.messages)) {
            for (const m of json.messages) {
              void this.handleIncomingMessage(m);
            }
          }
        }
      } catch {}
    }, 400);
  }

  private sendBroadcast(msg: any) {
    // Generar identificador único para deduplicar
    if (!msg.msgId) {
      msg.msgId = `${msg.type}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    }

    // Registrar como procesado localmente para evitar eco
    this.isDuplicate(msg.msgId);

    // 1. Canal local BroadcastChannel (mismo navegador / pestañas)
    if (this.localChannel) {
      try {
        this.localChannel.postMessage(msg);
      } catch {}
    }

    // 2. Puente local por Wi-Fi directo (/api/pistola)
    try {
      void fetch('/api/pistola/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg),
        cache: 'no-store',
      });
    } catch {}

    // 3. Canal Supabase Realtime anónimo (vía nube / 4G / internet)
    if (this.supabaseChannel && isSupabaseConfigured) {
      try {
        this.supabaseChannel.send({
          type: 'broadcast',
          event: 'pistola_msg',
          payload: msg,
        });
      } catch {}
    }
  }

  private async handleIncomingMessage(msg: any) {
    if (!msg || !msg.type || msg.pairingCode !== this.pairingCode) return;
    if (msg.msgId && this.isDuplicate(msg.msgId)) return;

    switch (msg.type) {
      case 'handshake':
        if (this.role === 'receptor') {
          this.connectedDeviceName = msg.deviceName || 'Dispositivo Móvil';
          this.isPaired = true;
          this.notifyStatus(true);
          // Responder confirmación con el contexto activo
          this.sendBroadcast({
            type: 'handshake_ack',
            pairingCode: this.pairingCode,
            receiverName: 'PC Colmado',
            context: this.currentContext,
          });
        }
        break;

      case 'handshake_ack':
        if (this.role === 'pistola') {
          this.currentContext = msg.context || 'pos';
          this.isPaired = true;
          if (this.handshakeTimer) {
            clearInterval(this.handshakeTimer);
            this.handshakeTimer = null;
          }
          this.notifyStatus(true);
        }
        break;

      case 'context_update':
        if (this.role === 'pistola') {
          this.currentContext = msg.context || 'pos';
          this.notifyStatus(true);
        }
        break;

      case 'scan_fired':
        if (this.role === 'receptor' && this.onScanHandler && msg.payload) {
          const res = await this.onScanHandler(msg.payload);
          if (res) {
            this.sendScanAck(res);
          }
        }
        break;

      case 'scan_ack':
        if (this.role === 'pistola' && this.onAckHandler && msg.ack) {
          this.onAckHandler(msg.ack);
        }
        break;

      case 'disconnect':
        this.notifyStatus(false);
        break;
    }
  }

  private notifyStatus(paired: boolean) {
    if (this.onStatusHandler) {
      this.onStatusHandler({
        paired,
        pairingCode: this.pairingCode,
        role: this.role,
        connectedDevice: this.connectedDeviceName,
        currentContext: this.currentContext,
      });
    }
  }
}

export const pistolaService = new PistolaRemoteService();
