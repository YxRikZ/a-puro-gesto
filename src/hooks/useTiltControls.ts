import { useCallback, useEffect, useRef, useState } from 'react';

export type TiltPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

interface UseTiltControlsOptions {
  enabled: boolean;
  inverted?: boolean;
  onTiltDown: () => void; // Correct!
  onTiltUp: () => void;   // Skip!
}

interface DeviceOrientationEventIOS {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function useTiltControls({
  enabled,
  inverted = false,
  onTiltDown,
  onTiltUp,
}: UseTiltControlsOptions) {
  const [permission, setPermission] = useState<TiltPermissionState>(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return 'unsupported';
    }
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventIOS;
    if (typeof ctor.requestPermission === 'function') {
      return 'prompt';
    }
    return 'granted';
  });

  const [sensorWorking, setSensorWorking] = useState(false);
  const [tiltState, setTiltState] = useState<'neutral' | 'down' | 'up'>('neutral');

  const neutralRef = useRef(true);
  const lastTriggerRef = useRef(0);
  const onDownRef = useRef(onTiltDown);
  const onUpRef = useRef(onTiltUp);

  useEffect(() => {
    onDownRef.current = onTiltDown;
    onUpRef.current = onTiltUp;
  }, [onTiltDown, onTiltUp]);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setPermission('unsupported');
      return false;
    }
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventIOS;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const result = await ctor.requestPermission();
        setPermission(result === 'granted' ? 'granted' : 'denied');
        return result === 'granted';
      } catch {
        setPermission('denied');
        return false;
      }
    }
    setPermission('granted');
    return true;
  }, []);

  useEffect(() => {
    if (!enabled || permission !== 'granted') {
      setTiltState('neutral');
      return;
    }

    const COOLDOWN_MS = 1150;
    const TRIGGER_DEG = 34;
    const NEUTRAL_DEG = 18;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null && e.gamma === null) return;
      setSensorWorking(true);

      const screenAngle =
        typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number'
          ? screen.orientation.angle
          : typeof (window as unknown as { orientation?: number }).orientation === 'number'
          ? (window as unknown as { orientation: number }).orientation
          : 90;

      // Normalized signed tilt away from upright vertical on forehead:
      // positive = tilted screen DOWN toward floor (Correct)
      // negative = tilted screen UP toward ceiling (Skip)
      let signedTilt = 0;

      if (screenAngle === 90 || screenAngle === -270) {
        // Landscape primary
        const gamma = e.gamma ?? -90;
        if (gamma >= 0) {
          signedTilt = 90 - gamma; // tilted face-down
        } else {
          signedTilt = -(90 + gamma); // tilted face-up
        }
      } else if (screenAngle === 270 || screenAngle === -90) {
        // Landscape secondary
        const gamma = e.gamma ?? 90;
        if (gamma <= 0) {
          signedTilt = 90 + gamma; // tilted face-down
        } else {
          signedTilt = -(90 - gamma); // tilted face-up
        }
      } else {
        // Portrait fallback (beta = 90 is upright vertical)
        const beta = e.beta ?? 90;
        signedTilt = beta - 90;
      }

      if (inverted) {
        signedTilt = -signedTilt;
      }

      const now = Date.now();

      if (Math.abs(signedTilt) <= NEUTRAL_DEG) {
        neutralRef.current = true;
        setTiltState('neutral');
        return;
      }

      if (!neutralRef.current || now - lastTriggerRef.current < COOLDOWN_MS) {
        return;
      }

      if (signedTilt >= TRIGGER_DEG) {
        neutralRef.current = false;
        lastTriggerRef.current = now;
        setTiltState('down');
        onDownRef.current();
      } else if (signedTilt <= -TRIGGER_DEG) {
        neutralRef.current = false;
        lastTriggerRef.current = now;
        setTiltState('up');
        onUpRef.current();
      }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [enabled, permission, inverted]);

  return {
    permission,
    sensorWorking,
    tiltState,
    requestPermission,
    needsExplicitPrompt: permission === 'prompt',
  };
}
