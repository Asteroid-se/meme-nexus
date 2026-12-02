import type { EventInfo } from '../lib/api'
import { DEFAULT_BANDS } from '../lib/game'

export const EVENT: EventInfo = {
  id: 'ev1',
  slug: 'eral',
  name: 'ERAL MUN 2026',
  logoUrl: null,
  primaryColor: '#C8102E',
  hostNamePossessive: "Çağrı'nın",
  sponsorName: 'Deniz Tek',
  rewardText: null,
  playLimit: 3,
  certBands: DEFAULT_BANDS,
  roles: [
    { name: 'Head of Entertainment', isImportant: true },
    { name: 'Delege', isImportant: false },
  ],
}
