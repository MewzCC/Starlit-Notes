import type { StationId } from './island'

export default function StationArt({ id }: { id: StationId }) {
  return (
    <img
      className="drift__station-art"
      src={`/assets/landmarks/${id}.webp`}
      alt=""
      width={680}
      height={680}
    />
  )
}
