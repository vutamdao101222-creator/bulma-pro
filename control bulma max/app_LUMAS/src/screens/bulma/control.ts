import type {LumiasDevice} from '../../services/devices';

export type Level = 1 | 2 | 3;
export type Mode = Level | 'auto' | 'night';
export type Intent =
  | {key: 'mode'; value: Mode}
  | {key: 'power' | 'led' | 'childLock'; value: boolean};
export type WireCommand = {type: string; value: string | number | boolean};
type Send = (type: string, value: WireCommand['value'], signal: AbortSignal) => Promise<unknown>;

// Add only confirmed firmware mappings. The supplied source encodes auto/night as NaN.
export const smartCommands: Partial<Record<'auto' | 'night', WireCommand>> = {};
export function commandFor(intent: Intent): WireCommand | undefined {
  if (intent.key !== 'mode') return {type: intent.key, value: intent.value};
  if (intent.value === 'auto' || intent.value === 'night') return smartCommands[intent.value];
  return [1, 2, 3].includes(intent.value) ? {type:'fanLevel', value:intent.value} : undefined;
}
export function readMode(raw: LumiasDevice | LumiasDevice['fanLevel']): Mode | undefined {
  if (typeof raw === 'object' && raw) {
    if (raw.mode === 0 || raw.mode === 1 || raw.mode === 2) return raw.mode + 1 as Level;
    raw = raw.fanLevel;
  }
  const text = String(raw ?? '').toLowerCase().trim();
  if (text === 'auto' || text === 'night') return text;
  if (/^[123]$/.test(text)) return Number(text) as Level;
  return undefined;
}
function hasPower(d: LumiasDevice) {
  return d.powerReported !== false && typeof d.power === 'boolean';
}
function report(d: LumiasDevice, key: Intent['key']) {
  if (key === 'mode') return readMode(d);
  if (key === 'childLock') return d.childLock;
  if (key === 'led') return d.led;
  return hasPower(d) ? d.power : undefined;
}
export function errorText(error: unknown) {
  const msg = error instanceof Error ? error.message : '';
  if (/COMMAND_WRITE_403/.test(msg)) return 'Tài khoản chưa được cấp quyền điều khiển.';
  if (/AUTH_|COMMAND_WRITE_401/.test(msg)) return 'Vui lòng đăng nhập lại.';
  return 'Gửi lệnh không thành công. Kiểm tra kết nối và thử lại.';
}
export type Operation = {
  target: Intent;
  phase: 'sending' | 'waiting';
};
type FieldFeedback = {pending?: Operation; message?: string};
type Field = Intent['key'];
export type Feedback = {pending: Partial<Record<Field, Operation>>; message?: string};

export function levelAt(x: number, width: number): Level | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return undefined;
  return Math.min(3, Math.max(1, 1 + Math.floor(3 * x / width))) as Level;
}
type Flight = {
  target: Intent;
  controller: AbortController;
  submitted: boolean;
  observed: boolean;
  timeout?: ReturnType<typeof setTimeout>;
};
const same = (a: Intent, b: Intent) => a.key === b.key && a.value === b.value;

// No render-loop work. This queue is owned by one mounted device and user.
class FieldQueue {
  private active?: Flight;
  private latest?: Intent;
  private disposed = false;
  private device: LumiasDevice;
  private send: Send;
  private publish: (value: FieldFeedback) => void;
  private expireMs: number;
  constructor(device: LumiasDevice, send: Send, publish: (value: FieldFeedback) => void, expireMs = 8000) {
    this.device = device;
    this.send = send;
    this.publish = publish;
    this.expireMs = expireMs;
  }
  resume() { this.disposed = false; }
  dispose() {
    this.disposed = true;
    this.active?.controller.abort();
    clearTimeout(this.active?.timeout);
    this.active = undefined;
    this.latest = undefined;
  }
  sync(next: LumiasDevice) {
    if (this.disposed || next.id !== this.device.id) return;
    const before = this.device;
    this.device = next;
    const flight = this.active;
    if (!flight) return;
    const {key,value} = flight.target;
    if (!next.online || (next.childLock && key !== 'childLock') ||
        ((!next.power || !hasPower(next)) && (key === 'mode' || key === 'led'))) {
      this.finish('Trạng thái máy vừa thay đổi. Vui lòng kiểm tra lại.');
      return;
    }
    // A PM1.0 update or a repeated snapshot is not an acknowledgement.
    if (report(before,key) !== report(next,key)) {
      flight.observed = report(next,key) === value;
      if (flight.observed && flight.submitted) this.finish();
    }
  }
  private blocked(intent: Intent) {
    if (!this.device.online) return 'Máy đang ngoại tuyến.';
    if (this.device.childLock && intent.key !== 'childLock') return 'Tắt khóa trẻ em để điều khiển.';
    // A missing power report is common during the first subscription. It must
    // not block optimistic UI; only an explicit reported-off state blocks it.
    if ((intent.key === 'mode' || intent.key === 'led') && hasPower(this.device) && !this.device.power)
      return 'Bật máy trước khi điều khiển.';
    if (intent.key !== 'mode' && report(this.device,intent.key) === undefined)
      return 'Chưa nhận được trạng thái của chức năng này.';
    if (!commandFor(intent)) return 'Chế độ này chưa khả dụng trong phiên bản hiện tại.';
    return '';
  }
  private feedback(message?: string) {
    const p = this.active;
    this.publish(p ? {pending:{target:this.latest ?? p.target,
      phase: p.submitted && !this.latest ? 'waiting':'sending'},message} : {message});
  }
  dropQueued() {
    if (this.latest) {this.latest = undefined; this.feedback();}
  }
  private finish(message?: string) {
    if (this.active && !this.active.submitted) this.active.controller.abort();
    clearTimeout(this.active?.timeout);
    this.active = undefined;
    this.latest = undefined;
    this.feedback(message);
  }
  request = (intent: Intent) => {
    if (this.disposed) return;
    const reason = this.blocked(intent);
    if (reason) { this.feedback(reason); return; }
    const current = this.active;
    if (current) {
      if (intent.key !== 'mode') {
        this.feedback('Đang chờ trạng thái máy.'); return;
      }
      if (same(intent,current.target)) {
        this.latest = undefined;
        this.feedback();
        return;
      }
      if (current.submitted) {
        clearTimeout(current.timeout);
        this.start(intent);
      } else {
        this.latest = intent;
        this.feedback();
      }
      return;
    }
    if (report(this.device,intent.key) === intent.value) { this.feedback(); return; }
    this.start(intent);
  };
  private start(intent: Intent) {
    const wire = commandFor(intent);
    if (!wire || this.disposed) return;
    const job: Flight = {target:intent,controller:new AbortController(),submitted:false,observed:false};
    this.active = job;
    this.latest = undefined;
    this.feedback();
    job.timeout = setTimeout(() => {
      if (this.active === job) this.finish('Chưa có xác nhận. Đang hiển thị dữ liệu máy gần nhất.');
    },this.expireMs);
    // Commit the visual intent first. No retries or writes on a cancelled touch.
    Promise.resolve().then(async () => {
      if (this.disposed || this.active !== job) return;
      try {
        await this.send(wire.type,wire.value,job.controller.signal);
        if (this.disposed || this.active !== job) return;
        job.submitted = true;
        const queued = this.latest;
        if (queued) {
          clearTimeout(job.timeout);
          const blocked = this.blocked(queued);
          if (blocked) this.finish(blocked);
          else this.start(queued);
        } else if (job.observed) this.finish();
        else this.feedback();
      } catch (error) {
        if (this.active !== job || this.disposed) return;
        const next = this.latest;
        // A failed older choice must not undo a newer choice. Never replay a denied write.
        if (next && !/AUTH_|COMMAND_WRITE_40[13]/.test(error instanceof Error ? error.message : '') &&
            !this.blocked(next) && report(this.device, next.key) !== next.value) {
          clearTimeout(job.timeout);
          this.start(next);
        } else this.finish(errorText(error));
      }
    });
  }
}

// An unanswered LED write must not freeze fan controls or the power button.
export class ControlQueue {
  private lanes: Record<Field, FieldQueue>;
  private pending: Feedback['pending'] = {};
  private disposed = false;
  private publish: (value: Feedback) => void;

  constructor(device: LumiasDevice, send: Send, publish: (value: Feedback) => void, expireMs = 8000) {
    this.publish = publish;
    const lane = (key: Field) => new FieldQueue(device,send,({pending,message}) => {
      if (this.disposed) return;
      this.pending = {...this.pending};
      if (pending) this.pending[key] = pending;
      else delete this.pending[key];
      publish({pending:this.pending,message});
    },expireMs);
    this.lanes = {power:lane('power'),childLock:lane('childLock'),led:lane('led'),mode:lane('mode')};
  }
  resume() {
    this.disposed = false;
    Object.values(this.lanes).forEach(lane => lane.resume());
  }
  dispose() {
    this.disposed = true;
    this.pending = {};
    Object.values(this.lanes).forEach(lane => lane.dispose());
  }
  sync(device: LumiasDevice) { Object.values(this.lanes).forEach(lane => lane.sync(device)); }
  request = (intent: Intent) => {
    if (this.disposed) return;
    if (this.pending.power || this.pending.childLock) {
      this.publish({pending:this.pending,message:'Đang chờ máy cập nhật nguồn hoặc khóa.'});
      return;
    }
    this.lanes[intent.key].request(intent);
    // A queued speed change must not be dispatched after the user turns off or locks the unit.
    if (this.pending.power || this.pending.childLock) this.lanes.mode.dropQueued();
  };
}
