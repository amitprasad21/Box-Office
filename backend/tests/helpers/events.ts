/** The canonical event keys (API-SPECIFICATION 4.3); `deletedAt` is never returned. */
export const EVENT_KEYS = [
  'capacity',
  'category',
  'code',
  'createdAt',
  'description',
  'id',
  'imageUrl',
  'name',
  'seatsAvailable',
  'startsAt',
  'ticketPriceCents',
  'updatedAt',
  'venue',
].sort();

export interface EventBody {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  startsAt: string;
  ticketPriceCents: number;
  capacity: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventPage {
  items: EventBody[];
  page: number;
  pageSize: number;
  total: number;
}
