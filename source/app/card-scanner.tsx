'use client';
import { useEffect, useState, useRef, type ChangeEvent } from 'react';
import { Camera, ImagePlus, SwitchCamera, X } from 'lucide-react';
import { extractRut } from '../lib/validation.mjs';

const noRut = 'Leí el código, pero no encontré un RUT válido. Puedes escribirlo manualmente.';

async function createReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import('@zxing/browser'), import('@zxing/library'),
  ]);
  return new BrowserMultiFormatReader(new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE, BarcodeFormat.PDF_417]],
    [DecodeHintType.TRY_HARDER, true],
  ]));
}

function CameraView({ facing, onRead }: { facing: 'environment' | 'user'; onRead: (rut: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState('Solicitando cámara…');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let stop: (() => void) | undefined;
    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setFailed(true);
        setMessage('Este enlace no permite abrir la cámara. Puedes elegir una foto o escribir el RUT.');
        return;
      }
      const reader = await createReader();
      if (!active) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!active || !video.current) { stream.getTracks().forEach(track => track.stop()); return; }
      const controls = await reader.decodeFromStream(stream, video.current, (result, _error, current) => {
        if (!active || !result) return;
        const rut = extractRut(result.getText());
        if (rut) { current.stop(); onRead(rut); }
        else setMessage(noRut);
      });
      stop = () => controls.stop();
      if (!active) stop();
      else setMessage(previous => previous === noRut ? previous : 'Encuadra el código del reverso y mantén el carnet quieto.');
    }
    void start().catch(error => {
      stream?.getTracks().forEach(track => track.stop());
      if (!active) return;
      setFailed(true);
      setMessage(error instanceof Error && error.name === 'NotAllowedError'
        ? 'La cámara está bloqueada. Permite el acceso o elige una foto.'
        : 'No pudimos abrir la cámara. Elige una foto o escribe el RUT.');
    });
    return () => {
      active = false;
      stop?.();
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [facing, onRead]);

  return <>
    {!failed && <div className="card-camera">
      <video ref={video} autoPlay muted playsInline aria-label="Vista de la cámara para la cédula" />
      <span aria-hidden="true" />
    </div>}
    <p className="scanner-message" role="status">{message}</p>
  </>;
}

export function CardScanner({ onRead }: { onRead: (rut: string) => void }) {
  const [open, setOpen] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const handler = useRef(onRead);
  handler.current = onRead;
  const complete = useRef((rut: string) => {
    handler.current(rut);
    setOpen(false);
    setMessage('RUT del apoderado leído. Revísalo antes de continuar.');
  });
  useEffect(() => () => { ++attempt.current; }, []);

  async function readPhoto(event: ChangeEvent<HTMLInputElement>) {
    const photo = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!photo) return;
    const version = ++attempt.current;
    const url = URL.createObjectURL(photo);
    setOpen(false);
    setReading(true);
    setMessage('Leyendo la foto…');
    try {
      const result = await (await createReader()).decodeFromImageUrl(url);
      if (version !== attempt.current) return;
      const rut = extractRut(result.getText());
      if (rut) complete.current(rut);
      else setMessage(noRut);
    } catch {
      if (version === attempt.current) setMessage('No pudimos leer el código de la foto. Prueba con una imagen nítida o escribe el RUT.');
    } finally {
      URL.revokeObjectURL(url);
      if (version === attempt.current) setReading(false);
    }
  }

  return <div className="card-scanner">
    {open && <CameraView key={facing} facing={facing} onRead={complete.current} />}
    <div className="scanner-actions">
      <button type="button" disabled={reading} onClick={() => { setMessage(''); setOpen(!open); }}>
        {open ? <X size={17}/> : <Camera size={17}/>} {open ? 'Cerrar cámara' : 'Escanear cédula del apoderado'}
      </button>
      <button type="button" disabled={reading} onClick={() => input.current?.click()}><ImagePlus size={17}/> Elegir foto del carnet</button>
      {open && <button type="button" onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')}><SwitchCamera size={17}/> Cambiar cámara</button>}
      <input ref={input} type="file" hidden accept="image/*" aria-label="Foto del carnet del apoderado" onChange={readPhoto} />
    </div>
    {message && <p role="status" className="scanner-message">{message}</p>}
  </div>;
}
