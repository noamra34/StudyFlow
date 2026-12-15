
export function isValidId(value: string): boolean {

  const id = Number(value);

  return (
    /^\d+$/.test(value) &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= 2147483647
  );
}
