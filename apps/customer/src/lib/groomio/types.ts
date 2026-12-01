// Shapes returned by the Groomio v2 database API (supabase/migrations/*_groomio_customer_api.sql).
export type ServiceIcon = 'scissors' | 'spark' | 'user' | 'users' | 'plus';
export type SalonService = { id: string; code: string | null; name: string; icon: ServiceIcon; price: number };
export type Salon = {
  id: string; slug: string; name: string; business: string; businessId: string; branch: string; area: string; address: string;
  phone: string; mapUrl: string | null; latitude: number | null; longitude: number | null; hue: number; photos: string[]; logo: string | null;
  open: boolean; opensAt: string; closesAt: string; queue: number; rating: number | null; reviewCount: number; services: SalonService[];
};
export type BarberStatus = 'available' | 'break' | 'off';
export type SalonBarber = { id: string; name: string; specialty: string; status: BarberStatus; rating: number | null };
export type PublicReview = { name: string; rating: number; comment: string; at: string };
export type SalonDetail = Salon & {
  description: string; arrivalWindow: number; barbers: SalonBarber[]; reviewList: PublicReview[]; siblings: { slug: string; branch: string }[];
};

export type StyleImage = { label: string; path: string };
export type Hairstyle = { id: string; category: string; name: string; description: string; how: string; thumb: string | null; images: StyleImage[] };
export type HairstyleCategory = { id: string; name: string };
export type Catalogue = { categories: HairstyleCategory[]; styles: Hairstyle[] };
export type StyleRef = { id: string; name: string; category: string; thumb: string | null };

export type QueueStatus = 'not_arrived' | 'arrived' | 'waiting' | 'in_service' | 'completed' | 'cancelled' | 'absent' | 'expired';
export type Ticket = {
  id: string; token: string; status: QueueStatus; type: 'remote' | 'walkin' | 'appointment'; name: string; service: string; serviceId: string;
  barber: { id: string; name: string } | null;
  salon: { slug: string; name: string; branch: string; address: string; phone: string; mapUrl: string | null; latitude: number | null; longitude: number | null; arrivalWindow: number };
  joinedAt: string; deadline: string | null; arrivedAt: string | null; startedAt: string | null; completedAt: string | null;
  ahead: number; aheadAtJoin: number; lane: { label: string; me: boolean; serving: boolean }[]; progress: number;
  price: { status: 'proposed' | 'agreed' | 'discuss' | null; proposed: number | null; agreed: number | null; collected: number | null; outstanding: number | null; paymentStatus: string | null };
  hairstyle: StyleRef | null; styleChangedAt: string | null; notes: string; hasPhoto: boolean; code: string | null;
  review: { rating: number; comment: string } | null; serverNow: string;
};
export type TicketRef = { id: string; key: string; token: string };
export type CustomerState = {
  profile: { name: string; phone: string | null; email: string | null } | null;
  favourites: string[]; unread: number; current: Ticket | null;
};
export type Visit = {
  id: string; token: string; service: string; salon: string; salonSlug: string; completedAt: string; hairstyle: StyleRef | null;
  agreed: number | null; collected: number | null; barber: string; review: { rating: number } | null;
};
export type AppNotification = { id: string; kind: 'join' | 'turn' | 'price' | 'done' | 'alert' | 'info'; message: string; read: boolean; at: string };
export type ProfileSummary = { visits: number; reviews: { salon: string; rating: number; comment: string }[] };
export type Appointment = { id: string; salon: string; salonSlug: string; service: string; barber: string | null; startsAt: string; status: 'requested' | 'accepted' | 'rejected' | 'cancelled' | 'completed' | 'no_show'; notes: string };
export type Photo = { mime: string; data: string };

export const isActive = (s: QueueStatus) => s === 'not_arrived' || s === 'arrived' || s === 'waiting' || s === 'in_service';
