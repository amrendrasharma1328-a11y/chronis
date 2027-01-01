import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const SOURCES = [
  { id: 'manual', name: 'In-app events', detail: 'Notes you add yourself', color: 'var(--blue)', icon: 'note', weight: 4 },
  { id: 'devices', name: 'Registered devices', detail: 'Your connected devices', color: 'var(--green)', icon: 'device', weight: 1 },
  { id: 'api', name: 'Device API', detail: 'Incoming device events', color: 'var(--amber)', icon: 'api', weight: 4 },
  { id: 'patterns', name: 'Repeated notes', detail: 'Patterns across different days', color: 'var(--red)', icon: 'pattern', weight: 1 },
];

const DESTINATIONS = [
  { id: 'events', name: 'Event history', detail: 'Your captured moments', icon: 'list' },
  { id: 'memories', name: 'Memories', detail: 'Decisions, intentions, patterns', icon: 'spark' },
  { id: 'ask', name: 'Ask Chronis', detail: 'Answers grounded in your data', icon: 'ask' },
  { id: 'citations', name: 'Source citations', detail: 'Trace memories to events', icon: 'link' },
];

const ROUTES = {
  manual: ['events', 'memories', 'ask'],
  devices: ['events', 'memories', 'ask', 'citations'],
  api: ['events', 'memories', 'ask', 'citations'],
  patterns: ['events', 'memories', 'ask', 'citations'],
};

const WEIGHTED_SOURCES = SOURCES.flatMap((source) => Array(source.weight).fill(source));
const numberFormat = new Intl.NumberFormat('en-US');
const emptyCounts = (items) => Object.fromEntries(items.map(({ id }) => [id, 0]));
const round = (value) => Number(value.toFixed(1));

function curve(x1, y1, x2, y2, vertical) {
  if (vertical) {
    const middle = round((y1 + y2) / 2);
    return `M ${round(x1)} ${round(y1)} C ${round(x1)} ${middle}, ${round(x2)} ${middle}, ${round(x2)} ${round(y2)}`;
  }
  const middle = round((x1 + x2) / 2);
  return `M ${round(x1)} ${round(y1)} C ${middle} ${round(y1)}, ${middle} ${round(y2)}, ${round(x2)} ${round(y2)}`;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = (event) => setReduced(event.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return reduced;
}

export default function MemoryFlow() {
  const diagramRef = useRef(null);
  const hubRef = useRef(null);
  const sourceRefs = useRef({});
  const destinationRefs = useRef({});
  const packetLayerRef = useRef(null);
  const timeoutRefs = useRef(new Set());
  const animationRefs = useRef(new Set());
  const pointerSource = useRef(null);
  const geometryRef = useRef({ width: 0, height: 0, paths: {} });
  const reducedMotion = useReducedMotion();
  const [geometry, setGeometry] = useState(geometryRef.current);
  const [activeSource, setActiveSource] = useState(null);
  const [sourceCounts, setSourceCounts] = useState(() => emptyCounts(SOURCES));
  const [destinationCounts, setDestinationCounts] = useState(() => emptyCounts(DESTINATIONS));
  const [hubCount, setHubCount] = useState(0);
  const [hubColor, setHubColor] = useState('var(--blue)');
  const [hubPulse, setHubPulse] = useState(0);
  const [destinationFlashes, setDestinationFlashes] = useState({});
  const flashSequence = useRef(0);

  const measure = useCallback(() => {
    const diagram = diagramRef.current;
    const hubElement = hubRef.current;
    if (!diagram || !hubElement) return;
    const bounds = diagram.getBoundingClientRect();
    const hub = hubElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const vertical = window.matchMedia('(max-width: 760px)').matches;
    const hubCenterX = hub.left - bounds.left + hub.width / 2;
    const hubCenterY = hub.top - bounds.top + hub.height / 2;
    const spread = (index, total) => (index - (total - 1) / 2) * 9;
    const paths = {};

    SOURCES.forEach((source, index) => {
      const element = sourceRefs.current[source.id];
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const sourceX = vertical ? rect.left - bounds.left + rect.width / 2 : rect.right - bounds.left;
      const sourceY = vertical ? rect.bottom - bounds.top : rect.top - bounds.top + rect.height / 2;
      const hubX = vertical ? hubCenterX + spread(index, SOURCES.length) : hub.left - bounds.left;
      const hubY = vertical ? hub.top - bounds.top : hubCenterY + spread(index, SOURCES.length);
      paths[`source-${source.id}`] = curve(sourceX, sourceY, hubX, hubY, vertical);
    });

    DESTINATIONS.forEach((destination, index) => {
      const element = destinationRefs.current[destination.id];
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const hubX = vertical ? hubCenterX + spread(index, DESTINATIONS.length) : hub.right - bounds.left;
      const hubY = vertical ? hub.bottom - bounds.top : hubCenterY + spread(index, DESTINATIONS.length);
      const destinationX = vertical ? rect.left - bounds.left + rect.width / 2 : rect.left - bounds.left;
      const destinationY = vertical ? rect.top - bounds.top : rect.top - bounds.top + rect.height / 2;
      paths[`destination-${destination.id}`] = curve(hubX, hubY, destinationX, destinationY, vertical);
    });

    const next = { width: bounds.width, height: bounds.height, paths };
    geometryRef.current = next;
    setGeometry(next);
  }, []);

  useLayoutEffect(() => {
    const diagram = diagramRef.current;
    if (!diagram) return undefined;
    const frame = window.requestAnimationFrame(measure);
    const settle = window.setTimeout(measure, 650);
    const observer = new ResizeObserver(measure);
    observer.observe(diagram);
    if (hubRef.current) observer.observe(hubRef.current);
    Object.values(sourceRefs.current).forEach((element) => element && observer.observe(element));
    Object.values(destinationRefs.current).forEach((element) => element && observer.observe(element));
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener('resize', measure);
      observer.disconnect();
    };
  }, [measure]);

  const schedule = useCallback((callback, delay) => {
    const timeout = window.setTimeout(() => {
      timeoutRefs.current.delete(timeout);
      callback();
    }, delay);
    timeoutRefs.current.add(timeout);
    return timeout;
  }, []);

  const animatePacket = useCallback((path, color, onArrival) => {
    const layer = packetLayerRef.current;
    if (!path || !layer) return false;

    const packet = document.createElement('span');
    packet.className = 'flow-packet';
    packet.setAttribute('aria-hidden', 'true');
    packet.style.setProperty('--packet-color', color);
    packet.style.offsetPath = `path("${path}")`;
    packet.style.offsetRotate = 'auto';
    packet.style.offsetAnchor = '100% 50%';
    layer.appendChild(packet);

    const animation = packet.animate(
      [{ offsetDistance: '0%' }, { offsetDistance: '100%' }],
      { duration: 620 + Math.random() * 260, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'forwards' },
    );
    animationRefs.current.add(animation);
    const remove = () => {
      animationRefs.current.delete(animation);
      packet.remove();
    };
    animation.onfinish = () => {
      remove();
      onArrival?.();
    };
    animation.oncancel = remove;
    if (document.hidden) animation.pause();
    return true;
  }, []);

  const handleSourceEvent = useCallback((source) => {
    if (reducedMotion || document.hidden) return;
    const sourcePath = geometryRef.current.paths[`source-${source.id}`];
    if (!sourcePath) return;
    setSourceCounts((counts) => ({ ...counts, [source.id]: counts[source.id] + 1 }));

    animatePacket(sourcePath, source.color, () => {
      setHubColor(source.color);
      setHubPulse((pulse) => pulse + 1);
      setHubCount((count) => count + 1);

      ROUTES[source.id].forEach((destinationId, index) => {
        schedule(() => {
          const path = geometryRef.current.paths[`destination-${destinationId}`];
          if (!path) return;
          animatePacket(path, source.color, () => {
            setDestinationCounts((counts) => ({ ...counts, [destinationId]: counts[destinationId] + 1 }));
            const flash = ++flashSequence.current;
            setDestinationFlashes((flashes) => ({ ...flashes, [destinationId]: flash }));
            schedule(() => {
              setDestinationFlashes((flashes) => flashes[destinationId] === flash
                ? { ...flashes, [destinationId]: 0 }
                : flashes);
            }, 700);
          });
        }, index * 70);
      });
    });
  }, [animatePacket, reducedMotion, schedule]);

  const fireBurst = useCallback((source) => {
    setActiveSource(source.id);
    if (reducedMotion) return;
    for (let index = 0; index < 10; index += 1) {
      schedule(() => handleSourceEvent(source), index * 55);
    }
  }, [handleSourceEvent, reducedMotion, schedule]);

  useEffect(() => {
    if (reducedMotion) return undefined;
    let interval;
    const updateTraffic = () => {
      window.clearInterval(interval);
      if (document.hidden) {
        animationRefs.current.forEach((animation) => animation.pause());
        return;
      }
      animationRefs.current.forEach((animation) => animation.play());
      interval = window.setInterval(() => {
        const source = activeSource
          ? SOURCES.find((item) => item.id === activeSource)
          : WEIGHTED_SOURCES[Math.floor(Math.random() * WEIGHTED_SOURCES.length)];
        if (source) handleSourceEvent(source);
      }, 230);
    };
    document.addEventListener('visibilitychange', updateTraffic);
    updateTraffic();
    return () => {
      document.removeEventListener('visibilitychange', updateTraffic);
      window.clearInterval(interval);
    };
  }, [activeSource, handleSourceEvent, reducedMotion]);

  useEffect(() => {
    if (!reducedMotion) return;
    timeoutRefs.current.forEach((timeout) => window.clearTimeout(timeout));
    timeoutRefs.current.clear();
    animationRefs.current.forEach((animation) => animation.cancel());
    animationRefs.current.clear();
  }, [reducedMotion]);

  useEffect(() => () => {
    timeoutRefs.current.forEach((timeout) => window.clearTimeout(timeout));
    animationRefs.current.forEach((animation) => animation.cancel());
    animationRefs.current.clear();
  }, []);

  const onPointerMove = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--pointer-x', `${event.clientX - bounds.left}px`);
    event.currentTarget.style.setProperty('--pointer-y', `${event.clientY - bounds.top}px`);
  };

  const active = SOURCES.find((source) => source.id === activeSource);
  const activeRoutes = active ? ROUTES[active.id] : [];
  const status = active
    ? `${active.name} routes events to ${activeRoutes.map((id) => DESTINATIONS.find((destination) => destination.id === id).name).join(', ')}.`
    : 'Demo traffic is simulated; no real account data is sent through this visualization.';

  return (
    <section className="memory-flow" aria-labelledby="memory-flow-title">
      <div className="memory-flow-heading">
        <div>
          <span className="landing-eyebrow">HOW YOUR MOMENTS MOVE</span>
          <h2 id="memory-flow-title">From everyday events to personal memory.</h2>
          <p>Follow an event from its source, through Chronis’s rules, to the places you can explore it.</p>
        </div>
        <Link className="btn primary landing-btn" to="/signup">Connect a source <span aria-hidden="true">→</span></Link>
      </div>

      <div
        className="flow-visual"
        ref={diagramRef}
        onTransitionEnd={measure}
        onAnimationEnd={measure}
      >
        {geometry.width > 0 && geometry.height > 0 && (
          <svg
            className="flow-wires"
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {SOURCES.map((source) => (
              <path
                key={`source-${source.id}`}
                className="flow-wire"
                d={geometry.paths[`source-${source.id}`] || ''}
                style={{
                  stroke: source.color,
                  opacity: active ? (active.id === source.id ? 0.75 : 0.05) : 0.2,
                }}
              />
            ))}
            {DESTINATIONS.map((destination) => {
              const isRouted = activeRoutes.includes(destination.id);
              return (
                <path
                  key={`destination-${destination.id}`}
                  className="flow-wire"
                  d={geometry.paths[`destination-${destination.id}`] || ''}
                  style={{
                    stroke: active && isRouted ? active.color : 'var(--wire-muted)',
                    opacity: active ? (isRouted ? 0.75 : 0.05) : 0.1,
                  }}
                />
              );
            })}
          </svg>
        )}

        <div className="flow-grid">
          <div className="flow-nodes flow-sources" aria-label="Event sources">
            {SOURCES.map((source) => (
              <button
                type="button"
                key={source.id}
                ref={(element) => { sourceRefs.current[source.id] = element; }}
                className={`flow-node flow-source${activeSource === source.id ? ' is-active' : ''}`}
                style={{ '--flow-color': source.color }}
                onPointerEnter={() => { pointerSource.current = source.id; setActiveSource(source.id); }}
                onPointerLeave={(event) => {
                  pointerSource.current = null;
                  if (document.activeElement !== event.currentTarget) {
                    setActiveSource((current) => current === source.id ? null : current);
                  }
                }}
                onFocus={() => setActiveSource(source.id)}
                onBlur={() => {
                  if (pointerSource.current !== source.id) {
                    setActiveSource((current) => current === source.id ? null : current);
                  }
                }}
                onPointerMove={onPointerMove}
                onClick={() => fireBurst(source)}
              >
                <span className={`flow-icon flow-icon-${source.icon}`} aria-hidden="true"><i /></span>
                <span className="flow-node-copy"><strong>{source.name}</strong><small>{sourceCounts[source.id]} demo events</small></span>
                <span className="flow-node-arrow" aria-hidden="true">↗</span>
              </button>
            ))}
          </div>

          <div className="flow-hub-wrap">
            <div
              className="flow-hub"
              ref={hubRef}
              style={{ '--hub-color': hubColor }}
              onPointerMove={onPointerMove}
            >
              {hubPulse > 0 && <span key={hubPulse} className="flow-ring" style={{ '--flow-color': hubColor }} aria-hidden="true" />}
              <span className="flow-hub-glyph" aria-hidden="true"><i /><b /></span>
              <strong>Chronis</strong>
              <span className="flow-hub-label">Memory engine</span>
              <small>{numberFormat.format(hubCount)} demo events</small>
            </div>
          </div>

          <div className="flow-nodes flow-destinations" aria-label="Where you can explore events">
            {DESTINATIONS.map((destination) => {
              const isRouted = activeRoutes.includes(destination.id);
              return (
                <div
                  key={destination.id}
                  ref={(element) => { destinationRefs.current[destination.id] = element; }}
                  className={`flow-node flow-destination${active && isRouted ? ' is-routed' : ''}${destinationFlashes[destination.id] ? ' is-flashing' : ''}`}
                  style={{ '--flow-color': active && isRouted ? active.color : 'var(--blue)' }}
                  onPointerMove={onPointerMove}
                >
                  <span className={`flow-icon flow-icon-${destination.icon}`} aria-hidden="true"><i /></span>
                  <span className="flow-node-copy"><strong>{destination.name}</strong><small>{destinationCounts[destination.id]} demo events</small></span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flow-packets" ref={packetLayerRef} aria-hidden="true" />
      </div>

      <p className="flow-status" role="status" aria-live="polite" aria-atomic="true">{status}</p>
      <p className="flow-hint">Point to or focus a source to inspect routes. Click one to replay a burst of demo events.</p>
    </section>
  );
}
