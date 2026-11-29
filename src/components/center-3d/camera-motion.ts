// Chuyển động máy quay tính theo thời gian thật (giây), không theo số khung hình: màn hình 60Hz, 120Hz hay máy yếu đều
// đi hết quãng đường trong cùng một khoảng thời gian.

/** Tốc độ đuổi theo đích của cột nút (xoay, phóng to, về tòa nhà chính). */
export const CAMERA_DAMPING = 10.5;
/** Độ cứng của chuyến bay tới đối tượng được chọn: tới nơi sau khoảng 0,7 giây. */
export const FLIGHT_STIFFNESS = 10;

/** Số giây của khung hình này. Khung đầu (cảnh vừa đứng yên) tính như 60Hz; máy khựng lâu thì không nhảy vọt. */
export function frameSeconds(last: number | null, now: number): number {
  return last === null ? 1 / 60 : Math.min(0.1, Math.max(0, (now - last) / 1000));
}

/** Phần của quãng đường còn lại sẽ đi trong `seconds`. */
export function dampFactor(rate: number, seconds: number): number {
  return 1 - Math.exp(-rate * seconds);
}

/** Một bước của lò xo tắt dần tới hạn (bắt đầu từ đứng yên thì không vượt qua đích); giữ vận tốc khi đích đổi giữa đường. */
export function springStep(value: number, goal: number, velocity: number, stiffness: number, seconds: number): { value: number; velocity: number } {
  const distance = value - goal;
  const push = velocity + stiffness * distance;
  const decay = Math.exp(-stiffness * seconds);
  return { value: goal + (distance + push * seconds) * decay, velocity: (velocity - stiffness * push * seconds) * decay };
}
