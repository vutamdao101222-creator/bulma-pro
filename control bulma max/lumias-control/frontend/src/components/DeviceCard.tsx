import { Cpu, EthernetPort, LockKeyhole, Radio, Router } from 'lucide-react'
import type { LanDevice } from '../types'
import { StatusPill } from './StatusPill'

type DeviceCardProps = {
  device: LanDevice
  selected: boolean
  onSelect: () => void
}

export function DeviceCard({ device, selected, onSelect }: DeviceCardProps) {
  const isCandidate = device.compatible === 'candidate'
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-2xl border bg-white p-5 text-left transition hover:-translate-y-0.5 hover:shadow-panel ${selected ? 'border-teal ring-2 ring-teal/10' : 'border-slate-200'}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`rounded-xl p-3 ${isCandidate ? 'bg-teal/10 text-teal' : 'bg-slate-100 text-slate-500'}`}>
            {isCandidate ? <Radio size={21} /> : <Router size={21} />}
          </div>
          <div>
            <p className="font-semibold text-ink">{device.model ?? (isCandidate ? 'MIoT device candidate' : 'LAN device')}</p>
            <p className="mt-0.5 text-sm text-slate-500">{device.hostname ?? device.ip}</p>
          </div>
        </div>
        <StatusPill label={isCandidate ? 'Candidate' : 'Observed'} tone={isCandidate ? 'green' : 'slate'} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-mist p-3">
          <div className="flex items-center gap-2 text-slate-500"><EthernetPort size={15} /> IP address</div>
          <p className="mt-1 font-mono text-xs text-ink">{device.ip}</p>
        </div>
        <div className="rounded-xl bg-mist p-3">
          <div className="flex items-center gap-2 text-slate-500"><Cpu size={15} /> Protocol</div>
          <p className="mt-1 font-mono text-xs text-ink">{device.protocol}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
        <span>{device.mac ?? 'MAC not available'}</span>
        {device.token_available ? <span className="flex items-center gap-1 text-emerald-700"><LockKeyhole size={14} /> Local token detected</span> : <span>Token not detected</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {device.discovery_sources.map((source) => <span key={source} className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">{source}</span>)}
      </div>
    </button>
  )
}
