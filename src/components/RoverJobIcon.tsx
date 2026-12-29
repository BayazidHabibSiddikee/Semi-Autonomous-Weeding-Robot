export default function RoverJobIcon({job}:{job:number}) {
  return <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {job===0?<path d="M16 3C13 9 7 15 7 21a9 9 0 0 0 18 0c0-6-6-12-9-18Z" fill="#89bcca"/>:
      job===1?<><path d="M9 28 22 7 M15 19C7 19 7 13 7 10c6 1 9 4 8 9Z M19 13c0-7 5-9 9-10 0 6-3 10-9 10Z" fill="#d9b65d"/></>:
      <><path d="M16 27V13 M16 19C8 19 6 14 5 8c7 0 11 4 11 11Z M16 15c0-7 5-10 12-11-1 7-5 11-12 11Z" fill="#91b35a"/></>}
  </svg>;
}
