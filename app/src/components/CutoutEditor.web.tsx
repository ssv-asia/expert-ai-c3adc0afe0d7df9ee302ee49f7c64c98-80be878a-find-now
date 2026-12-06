// Touch-up for a cut-out: paint away leftovers (Erase), paint back parts that were cut off (Restore), move around
// when zoomed. Everything happens on canvases in the page; the photo never leaves the device.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Chip } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { CutoutWork } from '@/lib/ml';

import type { CutoutEditorProps } from './CutoutEditor';

type Tool = 'erase' | 'restore' | 'move';
const SIZES = [
  { label: 'Fine', r: 0.012 },
  { label: 'Medium', r: 0.03 },
  { label: 'Large', r: 0.07 },
];
const ZOOMS = [1, 2, 4];

export function CutoutEditor({ work, saving, onSave, onReset, onUseOriginal }: CutoutEditorProps) {
  const theme = useTheme();
  const [tool, setTool] = useState<Tool>('erase');
  const [size, setSize] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [canUndo, setCanUndo] = useState(false);
  const holder = useRef<HTMLDivElement | null>(null);
  const view = useRef<HTMLCanvasElement | null>(null);
  const mask = useRef<HTMLCanvasElement | null>(null); // W x H, alpha = how much of the object is kept
  const scratch = useRef<HTMLCanvasElement | null>(null);
  const undo = useRef<ImageData[]>([]);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const panning = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const toolRef = useRef(tool);
  const sizeRef = useRef(size);
  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { sizeRef.current = size; }, [size]);

  const render = useCallback(() => {
    const v = view.current, m = mask.current, s = scratch.current;
    if (!v || !m || !s) return;
    const g = v.getContext('2d')!;
    g.clearRect(0, 0, v.width, v.height);
    // Removed parts stay faintly visible so they are easy to find and paint back.
    g.globalAlpha = 0.28;
    g.drawImage((work.photo as HTMLCanvasElement), 0, 0);
    g.globalAlpha = 1;
    const sg = s.getContext('2d')!;
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, s.width, s.height);
    sg.drawImage((work.photo as HTMLCanvasElement), 0, 0);
    sg.globalCompositeOperation = 'destination-in';
    sg.drawImage(m, 0, 0);
    g.drawImage(s, 0, 0);
  }, [work]);

  // Load the mask whenever a new piece of work arrives.
  useEffect(() => {
    const m = document.createElement('canvas');
    m.width = work.W; m.height = work.H;
    const img = m.getContext('2d')!.createImageData(work.W, work.H);
    for (let i = 0; i < work.alpha.length; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = work.alpha[i];
    }
    m.getContext('2d')!.putImageData(img, 0, 0);
    mask.current = m;
    const s = document.createElement('canvas');
    s.width = work.W; s.height = work.H;
    scratch.current = s;
    undo.current = [];
    render();
  }, [work, render]);

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * work.W, y: ((e.clientY - r.top) / r.height) * work.H };
  };

  const stamp = (x: number, y: number, restore: boolean) => {
    const m = mask.current!;
    const g = m.getContext('2d')!;
    const radius = SIZES[sizeRef.current].r * Math.max(work.W, work.H);
    const grad = g.createRadialGradient(x, y, radius * 0.55, x, y, radius);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = restore ? 'source-over' : 'destination-out';
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const restore = toolRef.current === 'restore';
    const radius = SIZES[sizeRef.current].r * Math.max(work.W, work.H);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (radius * 0.3)));
    for (let i = 1; i <= steps; i++) stamp(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps, restore);
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (toolRef.current === 'move') {
      const h = holder.current!;
      panning.current = { x: e.clientX, y: e.clientY, sl: h.scrollLeft, st: h.scrollTop };
      return;
    }
    const m = mask.current!;
    undo.current.push(m.getContext('2d')!.getImageData(0, 0, work.W, work.H));
    if (undo.current.length > 15) undo.current.shift();
    setCanUndo(true);
    const p = pointOf(e);
    drawing.current = p;
    stamp(p.x, p.y, toolRef.current === 'restore');
    render();
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panning.current) {
      const h = holder.current!;
      h.scrollLeft = panning.current.sl - (e.clientX - panning.current.x);
      h.scrollTop = panning.current.st - (e.clientY - panning.current.y);
      return;
    }
    if (!drawing.current) return;
    const p = pointOf(e);
    stroke(drawing.current, p);
    drawing.current = p;
    render();
  };
  const onUp = () => {
    drawing.current = null;
    panning.current = null;
  };

  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev || !mask.current) return;
    mask.current.getContext('2d')!.putImageData(prev, 0, 0);
    setCanUndo(undo.current.length > 0);
    render();
  };

  const save = () => {
    const m = mask.current;
    if (!m) return;
    const px = m.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, work.W, work.H).data;
    const alpha = new Uint8ClampedArray(work.W * work.H);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
    onSave(alpha);
  };

  const aspect = work.W / work.H;
  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: theme.backgroundElement }}>
        {React.createElement(
          'div',
          {
            ref: holder,
            style: { width: '100%', height: '100%', overflow: zoom > 1 ? 'auto' : 'hidden', touchAction: 'none', display: 'flex', alignItems: zoom > 1 ? 'flex-start' : 'center', justifyContent: zoom > 1 ? 'flex-start' : 'center' },
          },
          React.createElement('canvas', {
            ref: view,
            width: work.W,
            height: work.H,
            'aria-label': 'Cut-out preview',
            onPointerDown: onDown,
            onPointerMove: onMove,
            onPointerUp: onUp,
            onPointerCancel: onUp,
            style: {
              width: zoom === 1 ? undefined : `${zoom * 100}%`,
              maxWidth: zoom === 1 ? '100%' : undefined,
              maxHeight: zoom === 1 ? '100%' : undefined,
              aspectRatio: String(aspect),
              flexShrink: 0,
              touchAction: 'none',
              cursor: tool === 'move' ? 'grab' : 'crosshair',
              // checkerboard so transparent areas are obvious
              backgroundColor: '#d9d9d9',
              backgroundImage: 'linear-gradient(45deg,#bdbdbd 25%,transparent 25%,transparent 75%,#bdbdbd 75%),linear-gradient(45deg,#bdbdbd 25%,transparent 25%,transparent 75%,#bdbdbd 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0,10px 10px',
            },
          }),
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="Erase" selected={tool === 'erase'} onPress={() => setTool('erase')} />
        <Chip label="Restore" selected={tool === 'restore'} onPress={() => setTool('restore')} />
        {zoom > 1 ? <Chip label="Move" selected={tool === 'move'} onPress={() => setTool('move')} /> : null}
        <View style={{ width: 8 }} />
        {SIZES.map((s, i) => (
          <Chip key={s.label} label={s.label} selected={size === i} onPress={() => { setSize(i); if (tool === 'move') setTool('erase'); }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {ZOOMS.map((z) => (
          <Chip key={z} label={`${z}×`} selected={zoom === z} onPress={() => { setZoom(z); if (z === 1 && tool === 'move') setTool('erase'); }} />
        ))}
        <View style={{ width: 8 }} />
        <View style={{ opacity: canUndo ? 1 : 0.4 }}><Chip label="Undo" onPress={doUndo} /></View>
        <Chip label="Start over" onPress={onReset} />
      </View>
      <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
        Erase paints away what should not be there. Restore brings back parts that were cut off. Faint areas were removed.
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title="Use original photo" kind="secondary" onPress={onUseOriginal} disabled={saving} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title={saving ? 'Saving…' : 'Done'} icon="checkmark" onPress={save} disabled={saving} />
        </View>
      </View>
    </View>
  );
}

export type { CutoutWork };
