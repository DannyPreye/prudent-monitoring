/** Holds the shape of the page, so a click always answers at once. */
export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div className="bone h-8 w-64 max-w-full" />
      <div className="bone mt-3 mb-7 h-4 w-80 max-w-full" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="bone h-64 !rounded-2xl lg:col-span-2" />
        <div className="bone h-64 !rounded-2xl" />
        <div className="bone h-44 !rounded-2xl lg:col-span-3" />
      </div>
    </div>
  );
}
