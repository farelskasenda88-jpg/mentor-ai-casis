// Satu karakter tes kecermatan: angka/huruf ditulis biasa, simbol digambar dengan SVG buatan sendiri
// (tidak bergantung pada font HP, jadi tampil sama di semua perangkat dan sangat ringan).

const SHAPES: Record<string, React.ReactNode> = {
  bulat: <circle cx="12" cy="12" r="8" />,
  kotak: <rect x="4.5" y="4.5" width="15" height="15" />,
  segitiga: <path d="M12 3.5 21 20H3z" />,
  segitigaTurun: <path d="M3 4h18l-9 16.5z" />,
  bintang: <path d="m12 2.8 2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.8l-5.8 3.3 1.5-6.4-4.9-4.3 6.5-.6z" />,
  wajik: <path d="M12 2.5 20.5 12 12 21.5 3.5 12z" />,
  silang: <path d="m5.6 3.5 6.4 6.4 6.4-6.4 2.1 2.1-6.4 6.4 6.4 6.4-2.1 2.1-6.4-6.4-6.4 6.4-2.1-2.1 6.4-6.4-6.4-6.4z" />,
  tambah: <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" />,
  hati: <path d="M12 21s-8.5-5.3-8.5-11.2A4.6 4.6 0 0 1 12 7.1a4.6 4.6 0 0 1 8.5 2.7C20.5 15.7 12 21 12 21z" />,
  bulan: <path d="M15.5 3.2A9 9 0 1 0 20.8 15 7 7 0 0 1 15.5 3.2z" />,
  segienam: <path d="m12 2.5 8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" />,
  panah: <path d="M12 2.5 20 11h-5v10.5H9V11H4z" />,
  cincin: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z" fillRule="evenodd" />,
  petir: <path d="M13.5 2 4.5 13.5h6l-1.5 8.5 9.5-12h-6.2z" />,
  daun: <path d="M20.5 3.5C9 3.5 3.5 9 3.5 20.5 15 20.5 20.5 15 20.5 3.5z" />,
};

export function KcChar({ value, size = 32 }: { value: string; size?: number }) {
  if (value.startsWith("s:")) {
    const shape = SHAPES[value.slice(2)];
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-label={value.slice(2)} role="img">
        {value.slice(2) === "setengah" ? (
          <>
            <path d="M12 4a8 8 0 0 0 0 16z" />
            <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </>
        ) : (
          shape
        )}
      </svg>
    );
  }
  return (
    <span className="font-mono font-extrabold" style={{ fontSize: size * 0.9, lineHeight: `${size}px` }}>
      {value}
    </span>
  );
}
