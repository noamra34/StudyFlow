// The Hebrew option list is vertical. Right/Down move to the next radio.
export function radioTarget(key: string, index: number, count: number) {
  switch (key) {
    case "ArrowDown":
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowUp":
    case "ArrowLeft":
      return (index + count - 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
  }
}
