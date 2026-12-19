import { useGlobalState } from '../../context/GlobalStateContext';
import { LiveStrip } from './LiveStrip';

// Operator view: no configuration, no renaming, no adding or removing strips.
// Laid out for an 11" tablet in landscape; more than six strips scroll sideways.
export const LivePage = () => {
  const { strips } = useGlobalState();

  return (
    <main
      className="fixed inset-0 grid touch-pan-x select-none auto-cols-[minmax(124px,1fr)] grid-flow-col grid-rows-[minmax(0,1fr)] gap-2 overflow-x-auto bg-zinc-900 text-base text-white"
      style={{
        padding:
          'max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left))',
        WebkitTouchCallout: 'none'
      }}
    >
      {strips.map((strip) => (
        <LiveStrip key={strip.stripId} strip={strip} />
      ))}
    </main>
  );
};
