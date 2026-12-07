import { permanentRedirect } from 'next/navigation'

// the walk lives at /work now
export default function ForestPage() {
  permanentRedirect('/work')
}
