import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, LoaderCircle, X } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import { ErrorBox } from "./components";

export function QrCapture({ onRead }: { onRead: (raw: string) => void }) {
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const read = useRef(onRead);
  read.current = onRead;
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  useEffect(() => {
    if (!camera || !video.current) return;
    let closed = false;
    let controls: IScannerControls | undefined;
    const start = async () => {
      const { LottoQrReader } = await import("./qr-reader");
      if (closed || !video.current) return;
      controls = await new LottoQrReader(1000).decodeFromVideoDevice(
        undefined,
        video.current,
        (result, _, scanner) => {
          if (closed || !result) return;
          closed = true;
          scanner.stop();
          setCamera(false);
          read.current(result.getText());
        },
      );
      if (closed) controls.stop();
    };
    void start().catch((e) => {
      if (!closed) {
        setCamera(false);
        setError(
          e.name === "NotAllowedError"
            ? "카메라 권한이 없습니다. 사진을 선택하거나 번호를 붙여넣으세요."
            : "카메라를 열 수 없습니다. 사진 선택이나 번호판을 이용하세요.",
        );
      }
    });
    return () => {
      closed = true;
      controls?.stop();
    };
  }, [camera]);
  async function photo(file: File) {
    const task = ++generation.current;
    setCamera(false);
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 15 * 1024 * 1024
    ) {
      setError("15MB 이하의 JPG, PNG, WebP 사진을 선택하세요.");
      return;
    }
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const { LottoQrReader } = await import("./qr-reader");
      const result = await new LottoQrReader().decodeFromImageUrl(url);
      if (generation.current === task) read.current(result.getText());
    } catch {
      if (generation.current === task)
        setError(
          "사진에서 QR을 찾지 못했습니다. QR 부분이 크게 보이는 사진을 선택하거나 번호를 직접 입력하세요.",
        );
    } finally {
      URL.revokeObjectURL(url);
      if (generation.current === task) setBusy(false);
    }
  }
  return (
    <div className="capture">
      <div className="capture-buttons">
        <button
          type="button"
          className="button primary-soft"
          disabled={busy}
          onClick={() => {
            setError("");
            setCamera(!camera);
          }}
        >
          <Camera size={18} />
          {camera ? "촬영 닫기" : "QR 촬영"}
        </button>
        <button
          type="button"
          className="button subtle"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {busy ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <ImagePlus size={18} />
          )}{" "}
          {busy ? "사진 읽는 중" : "QR 사진 선택"}
        </button>
        <input
          hidden
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void photo(f);
          }}
        />
      </div>
      {camera && (
        <div className="camera-box">
          <video ref={video} playsInline muted />
          <button
            type="button"
            className="icon-button"
            aria-label="촬영 닫기"
            onClick={() => setCamera(false)}
          >
            <X size={18} />
          </button>
          <p>복권의 QR을 화면 중앙에 맞추세요.</p>
        </div>
      )}
      {error && <ErrorBox error={error} />}
    </div>
  );
}
