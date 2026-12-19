import throttle from 'lodash/throttle';
import { PointerEvent, ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  volumePosToVal,
  volumeValToPos
} from '../../components/strips/stripComponents/volumeSlider/VolumeSlider';
import { useGlobalState } from '../../context/GlobalStateContext';
import { useSamplingData } from '../../context/SamplingDataContext';
import { useWebSocket } from '../../context/WebSocketContext';
import { usePFLMix } from '../../hooks/usePFLMix';
import { TAudioStrip } from '../../types/types';

const MAX_POS = 127.99;

// [dB label, fader position], matching volumeValToPos
const SCALE: [string, number][] = [
  ['10', 128],
  ['5', 112],
  ['0', 96],
  ['-5', 80],
  ['-10', 64],
  ['-20', 48],
  ['-30', 32],
  ['-40', 24],
  ['-60', 8],
  ['-∞', 0]
];

const formatDB = (volume: number) => {
  const dB = 20 * Math.log10(volume);
  if (!(dB > -90)) return '-∞';
  return Math.abs(dB) < 0.05 ? '0.0' : dB.toFixed(1);
};

const MeterBar = ({ level }: { level?: number }) => {
  // -60 dB (empty) to 0 dB (full)
  const percent = Math.min(
    100,
    Math.max(0, (((level ?? -60) + 60) / 60) * 100)
  );
  return (
    <div className="relative h-full w-3.5 overflow-hidden rounded-sm bg-[linear-gradient(to_top,#0e0_0_66.7%,#ee0_66.7%_85%,#e00_85%)]">
      <div
        className="absolute inset-x-0 top-0 bg-[#111d] transition-[height] duration-100"
        style={{ height: `${100 - percent}%` }}
      />
    </div>
  );
};

// Dragging is relative: touching the fader never makes the level jump
const Fader = ({
  volume,
  label,
  onChange
}: {
  volume: number;
  label: string;
  onChange: (volume: number) => void;
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; y: number; pos: number } | null>(
    null
  );
  const pos = volumeValToPos(volume);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, y: e.clientY, pos };
  };

  const handlePointerMove = (e: PointerEvent) => {
    const start = drag.current;
    const height = trackRef.current?.clientHeight;
    if (!start || start.pointerId !== e.pointerId || !height) return;
    const next = start.pos + ((start.y - e.clientY) / height) * 128;
    onChange(volumePosToVal(Math.min(MAX_POS, Math.max(0, next))));
  };

  const handlePointerEnd = (e: PointerEvent) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null;
  };

  return (
    <div
      role="slider"
      aria-label={`Fader ${label}`}
      aria-valuetext={`${formatDB(volume)} dB`}
      aria-valuenow={pos}
      aria-valuemin={0}
      aria-valuemax={128}
      className="relative h-full w-20 cursor-ns-resize touch-none py-8"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
    >
      <div ref={trackRef} className="relative h-full">
        <div className="absolute inset-y-0 left-[52px] w-1.5 -translate-x-1/2 rounded bg-black" />
        {SCALE.map(([text, tick]) => (
          <div
            key={text}
            className={`absolute left-0 flex w-[68px] translate-y-1/2 items-center gap-1 text-xs ${text === '0' ? 'text-white' : 'text-gray-500'}`}
            style={{ bottom: `${(tick / 128) * 100}%` }}
          >
            <span className="w-6 text-right">{text}</span>
            <span className="h-px flex-1 bg-current opacity-50" />
          </div>
        ))}
        <div
          className="absolute left-[52px] flex h-16 w-12 -translate-x-1/2 translate-y-1/2 items-center rounded-lg bg-slider-green shadow-lg shadow-black/60"
          style={{ bottom: `${(pos / 128) * 100}%` }}
        >
          <div className="h-0.5 w-full bg-white/80" />
        </div>
      </div>
    </div>
  );
};

// Reacts on touch down, so it also works while another finger holds a fader
const LiveButton = ({
  active,
  activeColor,
  onPress,
  children
}: {
  active: boolean;
  activeColor: string;
  onPress: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={active}
    className={`w-full shrink-0 rounded-lg py-5 text-xl font-bold ${active ? activeColor : 'bg-zinc-600 text-white'}`}
    onPointerDown={onPress}
    // Keyboard activation; pointer clicks are already handled above
    onClick={(e) => e.detail === 0 && onPress()}
  >
    {children}
  </button>
);

export const LiveStrip = ({ strip }: { strip: TAudioStrip }) => {
  const { stripId, fader, input } = strip;
  const label = strip.label || `Strip ${stripId}`;
  const { updateStrip } = useGlobalState();
  const { sendMessage } = useWebSocket();
  const { stripsSamplingData } = useSamplingData();
  const { PFLMix, setPFLStripMuted } = usePFLMix();

  const volume = fader?.volume ?? 0;
  const muted = fader?.muted ?? false;
  const pfl = !(PFLMix?.inputs?.strips?.[stripId]?.muted ?? true);
  const meter = stripsSamplingData?.[stripId]?.pre_fader_meter;

  const sendVolume = useMemo(
    () =>
      throttle((value: number) => {
        sendMessage({
          type: 'set',
          resource: `/audio/strips/${stripId}/fader`,
          body: { volume: value }
        });
      }, 50),
    [sendMessage, stripId]
  );
  useEffect(() => () => sendVolume.flush(), [sendVolume]);

  const handleVolume = (value: number) => {
    updateStrip('strips', stripId, { fader: { volume: value } });
    sendVolume(value);
  };

  const toggleMute = () => {
    updateStrip('strips', stripId, { fader: { muted: !muted } });
    sendMessage({
      type: 'set',
      resource: `/audio/strips/${stripId}/fader`,
      body: { muted: !muted }
    });
  };

  const togglePFL = () => {
    // In the PFL mix, "muted" means PFL is off
    setPFLStripMuted('strips', stripId, pfl);
    sendMessage({
      type: 'set',
      resource: `/audio/mixes/1000/inputs/strips/${stripId}`,
      body: { muted: pfl }
    });
  };

  return (
    <section
      aria-label={label}
      className={`flex min-h-0 flex-col items-center gap-2 rounded-xl border-2 bg-strip-bg p-2 ${muted ? 'border-red-600' : 'border-transparent'}`}
    >
      <h2
        className="w-full shrink-0 truncate rounded-md bg-black/40 px-1 py-2 text-center text-lg font-semibold"
        title={label}
      >
        {label}
      </h2>

      <div className="flex min-h-0 flex-1 justify-center gap-2">
        <div className="flex h-full w-8 justify-center gap-1 py-8">
          <MeterBar level={meter?.peak_left} />
          {input?.is_stereo && <MeterBar level={meter?.peak_right} />}
        </div>
        <Fader volume={volume} label={label} onChange={handleVolume} />
      </div>

      <div className="shrink-0 text-base tabular-nums text-gray-300">
        {formatDB(volume)} dB
      </div>

      <LiveButton
        active={pfl}
        activeColor="bg-yellow-400 text-black"
        onPress={togglePFL}
      >
        PFL
      </LiveButton>
      <LiveButton
        active={muted}
        activeColor="bg-red-600 text-white"
        onPress={toggleMute}
      >
        MUTE
      </LiveButton>
    </section>
  );
};
