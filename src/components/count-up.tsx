"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * Số KPI đếm tăng dần từ 0 một lần lúc xuất hiện; về sau số đổi (dữ liệu được làm mới) thì hiện thẳng số mới. Số có phần
 * thập phân luôn hiện thẳng. HTML từ máy chủ luôn chứa số thật; hiệu ứng chỉ chạy ở trình duyệt và tắt khi người dùng bật
 * "giảm chuyển động".
 */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  // false khi đang hydrate trang do máy chủ dựng, true khi thành phần được dựng ngay ở trình duyệt (chuyển trang).
  const onClient = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [mountedOnClient] = useState(onClient);
  // Phần đã đếm được (0–1); null = không đếm, hiện số thật.
  const [part, setPart] = useState<number | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Trang tải lần đầu mà hydrate chậm thì người dùng đã thấy số thật: không đếm lại từ 0 nữa.
    if (!mountedOnClient && performance.now() > 1500) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / duration);
      setPart(progress < 1 ? 1 - (1 - progress) ** 3 : null);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      setPart(null);
    };
  }, [duration, mountedOnClient]);

  return <>{part === null || !Number.isInteger(value) ? value : Math.round(value * part)}</>;
}
