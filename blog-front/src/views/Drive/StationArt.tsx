import type { StationId } from './island'
import { mediaURL, recoverImage } from '../../utils/media'

export default function StationArt({ id }: { id: StationId }) {
  const path = `/assets/landmarks/${id}.webp`
  return (
    <img
      className="drift__station-art"
      src={mediaURL(path)}
      onError={(e) => recoverImage(e.currentTarget, path)}
      alt=""
      width={680}
      height={680}
    />
  )
}
