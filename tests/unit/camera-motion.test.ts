import { describe, expect, it } from "vitest";
import { CAMERA_DAMPING, FLIGHT_STIFFNESS, dampFactor, frameSeconds, springStep } from "@/components/center-3d/camera-motion";

function fly(fps: number, seconds: number, from = { value: 0, velocity: 0 }, goal = 10) {
  let state = from;
  for (let i = 0; i < Math.round(fps * seconds); i++) state = springStep(state.value, goal, state.velocity, FLIGHT_STIFFNESS, 1 / fps);
  return state;
}

describe("chuyển động máy quay", () => {
  it("đuổi theo đích như nhau ở 30, 60 và 120Hz", () => {
    const left = (fps: number) => (1 - dampFactor(CAMERA_DAMPING, 1 / fps)) ** (fps * 0.2);
    expect(left(30)).toBeCloseTo(left(60), 6);
    expect(left(120)).toBeCloseTo(left(60), 6);
    // Ở 60Hz giữ tốc độ quen thuộc: mỗi khung hình đi 16% quãng đường còn lại.
    expect(dampFactor(CAMERA_DAMPING, 1 / 60)).toBeCloseTo(0.16, 2);
  });

  it("bay như nhau ở mọi tần số, tới nơi sau khoảng 0,7 giây và không vượt qua đích", () => {
    expect(fly(30, 0.3).value).toBeCloseTo(fly(120, 0.3).value, 6);
    expect(fly(60, 0.7).value).toBeGreaterThan(9.9);
    let state = { value: 0, velocity: 0 };
    for (let i = 0; i < 120; i++) {
      state = springStep(state.value, 10, state.velocity, FLIGHT_STIFFNESS, 1 / 60);
      expect(state.value).toBeLessThanOrEqual(10);
    }
  });

  it("đổi đích giữa đường thì bay tiếp với vận tốc đang có", () => {
    const halfway = fly(60, 0.15);
    const kept = fly(60, 1 / 60, halfway, 20);
    const restarted = fly(60, 1 / 60, { value: halfway.value, velocity: 0 }, 20);
    expect(kept.value - halfway.value).toBeGreaterThan((restarted.value - halfway.value) * 3);
    expect(fly(60, 1.5, halfway, 20).value).toBeCloseTo(20, 2);
  });

  it("khung đầu tính như 60Hz, khựng lâu không nhảy vọt", () => {
    expect(frameSeconds(null, 5000)).toBeCloseTo(1 / 60, 6);
    expect(frameSeconds(1000, 1008)).toBeCloseTo(0.008, 6);
    expect(frameSeconds(1000, 9000)).toBe(0.1);
  });
});
