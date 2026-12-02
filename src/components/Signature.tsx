export function Signature({ sponsorName }: { sponsorName?: string | null }) {
  return (
    <>
      {sponsorName ? <div className="sig-sponsor">Sponsor: {sponsorName}</div> : null}
      <div className="sig-nova" aria-label="Nova Edge">
        <img src="/brand/nova-edge-asteroid.svg" alt="" />
        <span>Nova Edge</span>
      </div>
    </>
  )
}
