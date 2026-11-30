export function integrateJump(position, velocity, gravity, seconds) {
  return {
    y: position + velocity * seconds - gravity * seconds ** 2 / 2,
    velocity: velocity - gravity * seconds,
  };
}
