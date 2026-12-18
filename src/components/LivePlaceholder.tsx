import {
  Radio,
  Monitor,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
} from "lucide-react";
function PanelTitle({
  icon,
  children,
  extra,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <div className="panel-title">
      <span>
        {icon}
        {children}
      </span>
      {extra}
    </div>
  );
}
export function LivePlaceholder() {
  return (
    <section className="panel live">
      <PanelTitle
        icon={<Radio size={17} />}
        extra={
          <span className="disconnected">
            <i />
            Terputus
          </span>
        }
      >
        Layar tayang
      </PanelTitle>
      <div className="live-inner">
        <div className="live-canvas">
          <Monitor size={29} />
          <strong>Keluaran belum dibuka</strong>
          <span>Kontrol proyektor hadir di Phase 3</span>
        </div>
        <button className="button secondary full" disabled>
          <ArrowUpRight size={15} />
          Buka jendela proyektor
        </button>
        <div className="live-divider" />
        <div className="live-position">
          <span>SLIDE SAAT INI</span>
          <strong>— / —</strong>
        </div>
        <div className="playback">
          <button disabled aria-label="Slide sebelumnya">
            <ChevronLeft size={18} />
          </button>
          <button disabled className="button gold">
            <Play size={15} />
            Tayangkan
          </button>
          <button disabled aria-label="Slide berikutnya">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="output-buttons">
          <button disabled>
            Hitam <kbd>B</kbd>
          </button>
          <button disabled>
            Teks kosong <kbd>C</kbd>
          </button>
        </div>
        <p className="live-help">
          Materi tampil ke jemaat hanya
          <br />
          setelah Anda memilih Tayangkan.
        </p>
      </div>
    </section>
  );
}
