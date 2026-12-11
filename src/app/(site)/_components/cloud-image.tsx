import { cloudinaryImageUrl } from "@/lib/media/url";

type Props = {
  cloudName: string | null;
  publicId: string;
  alt: string;
  width?: number;
  height?: number;
  sizes: string;
  /** Above-the-fold image: loads eagerly with high priority. */
  priority?: boolean;
  className?: string;
};

const WIDTHS = [320, 640, 960, 1280, 1920];

/** Responsive Cloudinary image: f_auto/q_auto, srcset, intrinsic size to avoid layout shift. No client JS. */
export function CloudImage({ cloudName, publicId, alt, width, height, sizes, priority, className }: Props) {
  if (!cloudName) return null;
  const urls = WIDTHS.map((w) => [w, cloudinaryImageUrl(cloudName, publicId, { width: w })] as const);
  if (urls.some(([, u]) => !u)) return null;
  const srcSet = urls.map(([w, u]) => `${u} ${w}w`).join(", ");
  const fallback = urls[2]![1]!;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves optimised, resized images
    <img
      src={fallback}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      {...(width && height ? { width, height } : {})}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      {...(priority ? { fetchPriority: "high" as const } : {})}
      className={className}
    />
  );
}
