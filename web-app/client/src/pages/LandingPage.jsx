import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Scissors,
  Clock,
  ShieldCheck,
  ChevronRight,
  UserCheck,
  Calendar,
  Sparkles,
  Award,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  BarberPoleIcon,
  ClippersIcon,
  StraightRazorIcon,
  BeardCombIcon,
} from '../components/icons/BarberIcons';

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getCategoryIcon(category) {
  switch (category) {
    case 'fade':
      return ClippersIcon;
    case 'beard':
    case 'shave':
      return StraightRazorIcon;
    case 'facial':
      return Sparkles;
    case 'addon':
      return BeardCombIcon;
    default:
      return Scissors;
  }
}

const FALLBACK_SERVICES = [
  {
    _id: 'fb-haircut',
    name: 'Executive Standard Haircut',
    category: 'haircut',
    description: 'Tailored scissor-and-clipper cut finished with neck shave and styling.',
    price: 20,
    baselineDurationMinutes: 25,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'low',
    isAddon: false,
  },
  {
    _id: 'fb-fade',
    name: 'Precision Skin Fade',
    category: 'fade',
    description: 'Seamless zero-gap taper fade with foil finish and sharp hairline detailing.',
    price: 28,
    baselineDurationMinutes: 45,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'high',
    isAddon: false,
  },
  {
    _id: 'fb-beard',
    name: 'Beard Sculpt & Razor Lineup',
    category: 'beard',
    description: 'Clipper graduation, straight-razor cheek/neck crisp line, and conditioning oil.',
    price: 15,
    baselineDurationMinutes: 15,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'medium',
    isAddon: false,
  },
  {
    _id: 'fb-shave',
    name: 'Traditional Hot Towel Shave',
    category: 'shave',
    description: 'Two steamed eucalyptus towels, rich lather, straight-razor shave, and cooling balm.',
    price: 22,
    baselineDurationMinutes: 25,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'low',
    isAddon: false,
  },
  {
    _id: 'fb-facial',
    name: 'Executive Purifying Facial',
    category: 'facial',
    description: 'Deep pore steam cleanse, exfoliating scrub, charcoal mask, and soothing hydration.',
    price: 35,
    baselineDurationMinutes: 30,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'low',
    isAddon: false,
  },
  {
    _id: 'fb-combo',
    name: 'Full Grooming Combo (Cut + Beard + Shave)',
    category: 'combo',
    description: 'Complete haircut or fade paired with beard sculpting and hot-towel neck finish.',
    price: 42,
    baselineDurationMinutes: 55,
    cleanupBufferMinutes: 10,
    maintenanceLevel: 'medium',
    isAddon: false,
  },
];

const TIME_OPTIONS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00',
];

const SUPPORTED_HAIRSTYLES = [
  {
    id: 'textured-french-crop',
    name: 'Textured French Crop',
    image: '/images/hairstyles/textured-french-crop.jpg',
  },
  {
    id: 'high-skin-fade',
    name: 'High Skin Fade',
    image: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'modern-pompadour',
    name: 'Modern Pompadour',
    image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'classic-side-part',
    name: 'Classic Side Part',
    image: '/images/hairstyles/classic-side-part.jpg',
  },
  {
    id: 'messy-textured-quiff',
    name: 'Messy Textured Quiff',
    image: '/images/hairstyles/messy-textured-quiff.jpg',
  },
  {
    id: 'curly-top-high-fade',
    name: 'Curly Top High Fade',
    image: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mid-drop-fade',
    name: 'Mid Drop Fade',
    image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'low-taper-fade',
    name: 'Low Taper Fade',
    image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'slick-back-undercut',
    name: 'Slick Back Undercut',
    image: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'buzz-cut-razor-lineup',
    name: 'Buzz Cut & Razor Lineup',
    image: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'ivy-league-crew',
    name: 'Ivy League Crew Cut',
    image: 'https://images.unsplash.com/photo-1480455624313-e29b44bbfde1?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'curtain-bangs-flow',
    name: 'Curtain Bangs Middle Part',
    image: 'https://images.unsplash.com/photo-1519345182560-3f2917c472ef?auto=format&fit=crop&w=600&q=80',
  },
];

const DUMMY_BARBERS = [
  {
    _id: 'dummy-1',
    name: 'Zain Abbas',
    barberProfile: {
      title: 'Master Fade Specialist',
      bio: 'Precision skin fades, textured crops, and razor lineups.',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      specialties: ['Skin Fade', 'Textured Crop', 'Razor Lineup'],
    },
  },
  {
    _id: 'dummy-2',
    name: 'Bilal Raza',
    barberProfile: {
      title: 'Senior Classic Barber',
      bio: 'Scissor cuts, pompadours, and hot-towel beard sculpting.',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
      specialties: ['Classic Pompadour', 'Scissor Cut', 'Beard Sculpting'],
    },
  },
  {
    _id: 'dummy-3',
    name: 'Hamza Tariq',
    barberProfile: {
      title: 'Beard & Contour Stylist',
      bio: 'Modern taper fades, curly top shaping, and straight-razor grooming.',
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
      specialties: ['Drop Fade', 'Curly Top', 'Hot Towel Shave'],
    },
  },
];

function generateDefaultHalfHourSlots(dateStr) {
  const slots = [];
  for (let mins = 8 * 60; mins < 20 * 60; mins += 30) {
    const sh = String(Math.floor(mins / 60)).padStart(2, '0');
    const sm = String(mins % 60).padStart(2, '0');
    const eh = String(Math.floor((mins + 30) / 60)).padStart(2, '0');
    const em = String((mins + 30) % 60).padStart(2, '0');
    slots.push({
      startAt: `${dateStr}-${sh}:${sm}`,
      label: `${sh}:${sm} - ${eh}:${em}`,
      isBooked: false,
      isBreak: false,
    });
  }
  return slots;
}

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Public timeline range selector & half-hour Bookings Grid
  const [selectedBarberId, setSelectedBarberId] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [gridSlots, setGridSlots] = useState([]);

  useEffect(() => {
    Promise.all([api.get('/catalog/services'), api.get('/catalog/barbers')])
      .then(([svcRes, brbRes]) => {
        setServices(svcRes.data.services || []);
        const loadedBarbers = brbRes.data.barbers || [];
        setBarbers(loadedBarbers);
        if (loadedBarbers.length > 0) setSelectedBarberId(loadedBarbers[0]._id);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedBarberId || !selectedDate || selectedBarberId.startsWith('dummy-')) {
      setGridSlots(generateDefaultHalfHourSlots(selectedDate));
      return;
    }
    api
      .get('/bookings/grid', { params: { barberId: selectedBarberId, date: selectedDate } })
      .then((res) => {
        const s = res.data.slots || [];
        setGridSlots(s.length > 0 ? s : generateDefaultHalfHourSlots(selectedDate));
      })
      .catch(() => setGridSlots(generateDefaultHalfHourSlots(selectedDate)));
  }, [selectedBarberId, selectedDate]);

  const displayBarbers = barbers.length > 0 ? barbers : DUMMY_BARBERS;

  const effectiveServices = services.length > 0 ? services : FALLBACK_SERVICES;
  const primaryServices = effectiveServices.filter((s) => !s.isAddon);
  const addons = effectiveServices.filter((s) => s.isAddon);

  const ctaTarget = user
    ? user.role === 'admin'
      ? '/admin'
      : user.role === 'barber'
      ? '/barber'
      : '/customer'
    : '/auth';

  function handleTimelineBookNow(e) {
    e.preventDefault();
    if (!user) {
      navigate('/auth', {
        state: {
          toast: 'Login first',
          requestedSlot: { barberId: selectedBarberId, date: selectedDate, startTime, endTime },
        },
      });
      return;
    }
    if (user.role === 'admin') navigate('/admin');
    else if (user.role === 'barber') navigate('/barber');
    else navigate('/customer', { state: { barberId: selectedBarberId, date: selectedDate, startTime, endTime } });
  }

  return (
    <div>
      {/* Full-Screen Hero Section with Salon Background & Dark Opacity Overlay */}
      <section
        className="relative min-h-[calc(100vh-4.375rem)] flex items-center bg-obsidian text-white bg-cover bg-center"
        style={{ backgroundImage: "url('/images/salon-hero.jpg')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/70 to-obsidian/95" />
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-7">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brass/15 border border-brass/40 text-brass text-xs font-semibold uppercase tracking-[0.2em]">
            <BarberPoleIcon className="w-4 h-4" />
            Smart Barber AI — Executive Grooming Lounge
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-tight text-white">
            Precision Cuts, Transparent Time, Zero Double-Booking.
          </h1>

          <p className="text-gray-200 text-base sm:text-xl max-w-3xl mx-auto leading-relaxed">
            Discover hairstyles matched to your face shape, preview 32+ real barbershop cuts on
            your own portrait, reserve conflict-free intervals, and settle with Cash or verified
            Online Checkout.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 pt-3">
            <Link
              to="/services"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-sm transition-colors shadow-lg"
            >
              Book Now
              <ChevronRight className="w-4 h-4" />
            </Link>
            <a
              href="#hairstyles"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-white/30 bg-black/30 hover:bg-white/10 text-white font-medium text-sm transition-colors"
            >
              Explore Hairstyles
            </a>
            <Link
              to="/services"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-brass/50 bg-obsidian/70 hover:bg-obsidian text-brass font-semibold text-sm transition-colors"
            >
              Explore Services
            </Link>
          </div>
        </div>
      </section>

      {/* Half-Hour Bookings Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="bg-surface rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-[0.2em] text-oxblood font-semibold">
                Live Half-Hour Availability
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-obsidian">
                Bookings Grid ({selectedDate})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedBarberId || displayBarbers[0]?._id}
                onChange={(e) => setSelectedBarberId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-canvas"
              >
                {displayBarbers.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                min={todayString()}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-mono bg-canvas"
              />
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-white border border-gray-300 inline-block" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-red-600 inline-block" />
                  Unavailable / Booked
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
            {gridSlots.map((slot) => (
              <div
                key={slot.startAt}
                className={`p-2.5 rounded-lg border text-center font-mono text-xs ${
                  slot.isBooked || slot.isBreak
                    ? 'bg-red-600 text-white border-red-700 font-semibold'
                    : 'bg-white text-obsidian border-gray-300'
                }`}
              >
                <div>{slot.label}</div>
                <div className="text-[10px] uppercase mt-0.5">
                  {slot.isBooked || slot.isBreak ? 'Unavailable' : 'Available'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Supported Hairstyles Showcase */}
      <section id="hairstyles" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-200 pb-5">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] text-oxblood font-semibold">
              AI Style Model Gallery
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-obsidian mt-1">
              Supported Men&apos;s Hairstyles
            </h2>
          </div>
          <p className="text-sm text-muted max-w-md">
            Our recommendation engine evaluates 32+ barbershop cuts matched to your facial
            proportions.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {SUPPORTED_HAIRSTYLES.map((style) => (
            <div
              key={style.id}
              className="group bg-surface rounded-xl border border-gray-200 overflow-hidden hover:border-brass/70 hover:shadow-md transition-all"
            >
              <div className="aspect-[3/4] bg-obsidian overflow-hidden">
                <img
                  src={style.image}
                  alt={style.name}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.src = '/images/hairstyles/textured-french-crop.jpg';
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-3.5 bg-surface border-t border-gray-100">
                <h3 className="font-display text-sm sm:text-base font-bold text-obsidian text-center">
                  {style.name}
                </h3>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Salon Experience & Barbershop Heritage Section */}
      <section className="bg-obsidian text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
              The Lounge Standard
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold">
              Craftsmanship &amp; Grooming Ritual
            </h2>
            <p className="text-sm text-gray-300">
              Every appointment combines traditional barbershop discipline with modern scheduling
              precision.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: StraightRazorIcon,
                title: 'Hot Towel & Straight Razor',
                desc: 'Steamed eucalyptus towel prep and crisp straight-razor neck and cheek detailing.',
              },
              {
                icon: ClippersIcon,
                title: 'Zero-Gap Fade Craft',
                desc: 'Seamless skin tapers and scissor-over-comb blending tailored to head contour.',
              },
              {
                icon: ShieldCheck,
                title: 'Hospital-Grade Hygiene',
                desc: 'Sanitized clippers, fresh blades per guest, and dedicated 10-minute cleanup buffers.',
              },
              {
                icon: Award,
                title: 'Face-Shape Consultation',
                desc: 'Optional landmark-guided style matching before the first scissor cut.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-6 rounded-xl bg-slate-steel border border-white/10 space-y-3"
                >
                  <div className="w-11 h-11 rounded-lg bg-brass/15 text-brass flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-gray-300 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Services Catalog (FR-06) */}
      <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-200 pb-5">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] text-oxblood font-semibold">
              Transparent Menu
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-obsidian mt-1">
              Signature Services &amp; Time Allocations
            </h2>
          </div>
          <p className="text-sm text-muted max-w-md">
            Every booking displays baseline service minutes and cleanup buffer separately before
            confirmation.
          </p>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 rounded-xl bg-white border border-gray-200 animate-pulse p-5" />
            ))}
          </div>
        ) : primaryServices.length === 0 ? (
          <div className="rounded-xl bg-white border border-gray-200 p-8 text-center text-muted text-sm">
            No services loaded yet. Run the database seed script in <code className="font-mono">web-app/server</code> to populate the catalog.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {primaryServices.map((svc) => {
              const Icon = getCategoryIcon(svc.category);
              return (
                <div
                  key={svc._id}
                  className="bg-surface rounded-xl border border-gray-200 p-5 flex flex-col justify-between hover:border-brass/60 hover:shadow-sm transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-lg bg-obsidian text-brass flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-lg font-semibold text-obsidian">
                        ${svc.price.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-oxblood">
                        {svc.category}
                      </span>
                      <h3 className="font-display text-lg font-bold text-obsidian">{svc.name}</h3>
                    </div>
                    <p className="text-sm text-muted leading-relaxed">{svc.description}</p>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-gray-100 flex items-center justify-between text-xs font-mono text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-brass" />
                      {svc.baselineDurationMinutes}m + {svc.cleanupBufferMinutes}m cleanup
                    </span>
                    <span className="uppercase">{svc.maintenanceLevel} maint.</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {addons.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold text-obsidian mb-3">
              Optional Add-On Treatments
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {addons.map((addon) => (
                <div
                  key={addon._id}
                  className="flex items-center justify-between p-3.5 rounded-lg bg-canvas border border-gray-200/80"
                >
                  <div>
                    <p className="font-semibold text-sm text-obsidian">{addon.name}</p>
                    <p className="text-xs text-muted">{addon.description}</p>
                  </div>
                  <div className="text-right font-mono shrink-0 pl-3">
                    <p className="text-sm font-semibold text-obsidian">+${addon.price}</p>
                    <p className="text-[11px] text-muted">+{addon.baselineDurationMinutes} min</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div id="barbers" className="space-y-4 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-xs uppercase tracking-[0.2em] text-oxblood font-semibold">
                Master Craftsmen
              </span>
              <h3 className="font-display text-2xl font-bold text-obsidian mt-1">
                Meet Our Barbers
              </h3>
            </div>
            <p className="text-xs text-muted">
              Manage barber profiles and rosters from the Admin Console.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayBarbers.map((b) => (
              <div
                key={b._id}
                className="bg-surface rounded-xl border border-gray-200 overflow-hidden flex flex-col"
              >
                <div className="h-80 sm:h-96 bg-obsidian overflow-hidden">
                  {b.barberProfile?.avatarUrl ? (
                    <img
                      src={b.barberProfile.avatarUrl}
                      alt={b.name}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-brass">
                      <UserCheck className="w-12 h-12" />
                    </div>
                  )}
                </div>
                <div className="p-5 space-y-1.5 flex-1">
                  <h4 className="font-display text-lg font-bold text-obsidian">{b.name}</h4>
                  <p className="text-xs uppercase tracking-wider font-semibold text-brass-hover">
                    {b.barberProfile?.title || 'Master Barber'}
                  </p>
                  <p className="text-sm text-muted">{b.barberProfile?.bio}</p>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(b.barberProfile?.specialties || []).map((sp) => (
                      <span
                        key={sp}
                        className="text-[11px] px-2 py-0.5 rounded bg-canvas border border-gray-200 text-ink font-medium"
                      >
                        {sp}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-navy text-white p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-6 h-6 text-brass shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Privacy &amp; Manual Fallback Guarantee</p>
              <p className="text-xs text-gray-200 mt-0.5">
                Photo analysis requires explicit opt-in consent and can be deleted anytime. You can
                always book any service manually without uploading a photo.
              </p>
            </div>
          </div>
          <Link
            to={ctaTarget}
            className="px-4 py-2 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-xs uppercase tracking-wider shrink-0"
          >
            Start Booking
          </Link>
        </div>
      </section>
    </div>
  );
}
