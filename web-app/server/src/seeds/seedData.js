require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Service = require('../models/Service');
const RosterAndLeave = require('../models/RosterAndLeave');
const ShopConfig = require('../models/ShopConfig');

async function seed() {
  await connectDB();

  await ShopConfig.findOneAndUpdate(
    {},
    {
      shopName: 'Smart Barber AI Lounge',
      timezone: 'Asia/Karachi',
      currency: 'USD',
      slotIncrementMinutes: 5,
      defaultCleanupBufferMinutes: 10,
      cancellationWindowMinutes: 120,
      photoRetentionDays: 30,
      operatingHours: { open: '08:00', close: '20:00' },
    },
    { upsert: true, new: true }
  );

  const defaultPass = await User.hashPassword('Password123!');

  const admin = await User.findOneAndUpdate(
    { email: 'admin@smartbarber.ai' },
    {
      name: 'Touseef Admin',
      email: 'admin@smartbarber.ai',
      phone: '+923001112233',
      passwordHash: defaultPass,
      role: 'admin',
      isActive: true,
    },
    { upsert: true, new: true }
  );

  const barberSeeds = [
    {
      name: 'Zain Abbas',
      email: 'zain@smartbarber.ai',
      phone: '+923001112244',
      barberProfile: {
        title: 'Master Fade Specialist',
        bio: 'Precision skin fades, textured crops, and razor lineups.',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
        specialties: ['Skin Fade', 'Textured Crop', 'Razor Lineup'],
        durationAdjustmentMinutes: 0,
        isAcceptingWalkIns: true,
        canConfirmCash: true,
      },
    },
    {
      name: 'Bilal Raza',
      email: 'bilal@smartbarber.ai',
      phone: '+923001112255',
      barberProfile: {
        title: 'Senior Classic Barber',
        bio: 'Scissor cuts, pompadours, and hot-towel beard sculpting.',
        avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        specialties: ['Classic Pompadour', 'Scissor Cut', 'Beard Sculpting'],
        durationAdjustmentMinutes: 5,
        isAcceptingWalkIns: true,
        canConfirmCash: true,
      },
    },
  ];

  const barbers = [];
  for (const b of barberSeeds) {
    const doc = await User.findOneAndUpdate(
      { email: b.email },
      { ...b, passwordHash: defaultPass, role: 'barber', isActive: true },
      { upsert: true, new: true }
    );
    barbers.push(doc);
  }

  await User.findOneAndUpdate(
    { email: 'customer@smartbarber.ai' },
    {
      name: 'Ali Shan',
      email: 'customer@smartbarber.ai',
      phone: '+923009998877',
      passwordHash: defaultPass,
      role: 'customer',
      isActive: true,
    },
    { upsert: true, new: true }
  );

  // Weekly rosters (Sun-Sat, 08:00-20:00)
  for (const barber of barbers) {
    for (let day = 0; day <= 6; day += 1) {
      await RosterAndLeave.findOneAndUpdate(
        { barberId: barber._id, dayOfWeek: day, specificDate: null },
        {
          barberId: barber._id,
          dayOfWeek: day,
          shiftStart: '08:00',
          shiftEnd: '20:00',
          breaks: [],
          isLeaveDay: false,
        },
        { upsert: true, new: true }
      );
    }
  }

  const services = [
    {
      name: 'Executive Standard Haircut',
      slug: 'executive-standard-haircut',
      category: 'haircut',
      description: 'Tailored scissor-and-clipper cut finished with neck shave and styling.',
      price: 20,
      baselineDurationMinutes: 25,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oval', 'square', 'diamond'],
      hairLengthTags: ['short', 'medium'],
      maintenanceLevel: 'low',
      overlayTemplateKey: 'classic-side-part',
      recommendationReason: 'Balanced crown volume suits oval and square proportions with minimal daily styling.',
    },
    {
      name: 'Precision Skin Fade',
      slug: 'precision-skin-fade',
      category: 'fade',
      description: 'Seamless zero-gap taper fade with foil finish and sharp hairline detailing.',
      price: 28,
      baselineDurationMinutes: 45,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['round', 'oval', 'heart'],
      hairLengthTags: ['short', 'medium'],
      maintenanceLevel: 'high',
      overlayTemplateKey: 'textured-crop-fade',
      recommendationReason: 'Tight tapered sides elongate rounder facial contours and sharpen the jawline.',
    },
    {
      name: 'Classic Pompadour & Taper',
      slug: 'classic-pompadour-taper',
      category: 'haircut',
      description: 'Structured top volume swept back with clean tapered sides and matte finish.',
      price: 30,
      baselineDurationMinutes: 40,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['round', 'square', 'oval'],
      hairLengthTags: ['medium', 'long'],
      maintenanceLevel: 'medium',
      overlayTemplateKey: 'classic-pompadour',
      recommendationReason: 'Vertical lift adds structure and complements balanced or wider jawlines.',
    },
    {
      name: 'Textured Fringe Crop',
      slug: 'textured-fringe-crop',
      category: 'fade',
      description: 'Point-cut textured top with natural forward fringe and mid-drop fade.',
      price: 26,
      baselineDurationMinutes: 35,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oblong', 'heart', 'diamond'],
      hairLengthTags: ['short', 'medium'],
      maintenanceLevel: 'low',
      overlayTemplateKey: 'textured-crop-fade',
      recommendationReason: 'Forward texture softens higher foreheads and balances longer facial proportions.',
    },
    {
      name: 'Beard Sculpt & Razor Lineup',
      slug: 'beard-sculpt-razor-lineup',
      category: 'beard',
      description: 'Clipper graduation, straight-razor cheek/neck crisp line, and conditioning oil.',
      price: 15,
      baselineDurationMinutes: 15,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
      hairLengthTags: ['short', 'medium', 'long'],
      maintenanceLevel: 'medium',
      overlayTemplateKey: 'beard-sculpt',
      recommendationReason: 'Defines the lower third of the face for sharper symmetry.',
    },
    {
      name: 'Traditional Hot Towel Shave',
      slug: 'traditional-hot-towel-shave',
      category: 'shave',
      description: 'Two steamed eucalyptus towels, rich lather, straight-razor shave, and cooling balm.',
      price: 22,
      baselineDurationMinutes: 25,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
      hairLengthTags: ['short', 'medium', 'long'],
      maintenanceLevel: 'low',
    },
    {
      name: 'Executive Purifying Facial',
      slug: 'executive-purifying-facial',
      category: 'facial',
      description: 'Deep pore steam cleanse, exfoliating scrub, charcoal mask, and soothing hydration.',
      price: 35,
      baselineDurationMinutes: 30,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
      hairLengthTags: ['short', 'medium', 'long'],
      maintenanceLevel: 'low',
    },
    {
      name: 'Full Grooming Combo (Cut + Beard + Shave)',
      slug: 'full-grooming-combo',
      category: 'combo',
      description: 'Complete haircut or fade paired with beard sculpting and hot-towel neck finish.',
      price: 42,
      baselineDurationMinutes: 55,
      cleanupBufferMinutes: 10,
      isAddon: false,
      faceShapeTags: ['oval', 'round', 'square', 'heart', 'diamond', 'oblong'],
      hairLengthTags: ['short', 'medium', 'long'],
      maintenanceLevel: 'medium',
    },
    {
      name: 'Hot Towel & Charcoal Mask',
      slug: 'hot-towel-charcoal-mask',
      category: 'addon',
      description: 'Steamed eucalyptus towel treatment with detoxifying charcoal peel.',
      price: 10,
      baselineDurationMinutes: 10,
      cleanupBufferMinutes: 0,
      isAddon: true,
      faceShapeTags: [],
      hairLengthTags: [],
      maintenanceLevel: 'low',
    },
    {
      name: 'Beard Trim Add-On',
      slug: 'beard-trim-addon',
      category: 'addon',
      description: 'Quick beard shape-up and neckline tidy added to any haircut.',
      price: 12,
      baselineDurationMinutes: 15,
      cleanupBufferMinutes: 0,
      isAddon: true,
      faceShapeTags: [],
      hairLengthTags: [],
      maintenanceLevel: 'low',
    },
  ];

  for (const svc of services) {
    await Service.findOneAndUpdate({ slug: svc.slug }, svc, { upsert: true, new: true });
  }

  console.log('Seed completed successfully.');
  console.log('Demo Accounts (Password: Password123!):');
  console.log(`- Admin:    ${admin.email}`);
  console.log(`- Barber 1: ${barbers[0].email}`);
  console.log(`- Barber 2: ${barbers[1].email}`);
  console.log('- Customer: customer@smartbarber.ai');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
