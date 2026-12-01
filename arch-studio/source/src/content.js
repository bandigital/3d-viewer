// Studio copy. The name, e-mail and wording are placeholders: edit freely.
export const STUDIO = {
  name: 'BAN Digital',
  email: 'bandigital1@gmail.com',
  tagline: 'Architecture & interior design',
};

export const SERVICES = [
  {
    key: 'drawings',
    name: 'Concept & CAD Drawings',
    line: 'Every project starts on paper.',
    text: 'We survey your plot, test the brief against local rules and turn it into precise CAD drawings: site plan, floor plans and elevations.',
    items: ['Site analysis and survey', 'Floor plans at 1:100', 'Sections and elevations', 'Planning-ready drawing set'],
    hint: 'Drawings are being plotted line by line',
  },
  {
    key: 'model3d',
    name: '3D Modelling & Massing',
    line: 'See the house before it exists.',
    text: 'We lift the drawings into a 3D model, compare massing options against sun, views and neighbours, and agree the form with you.',
    items: ['Massing options', 'Sun and shadow studies', 'Context model of the street', 'Client review walkthrough'],
    hint: 'Volumes appear in their context',
  },
  {
    key: 'structure',
    name: 'Structural Design & Coordination',
    line: 'A frame that stands and stays out of the way.',
    text: 'Foundation, columns, beams and slabs are laid out with our engineers and coordinated with services, so nothing clashes on site.',
    items: ['Structural grid and frame layout', 'Foundation concept', 'Services coordination', 'Construction drawings'],
    hint: 'Foundation, columns, beams, slabs',
  },
  {
    key: 'envelope',
    name: 'Architecture & Facade',
    line: 'The skin that makes it a home.',
    text: 'Walls, openings, materials and roof are resolved in detail: daylight, thermal comfort, solar panels and the language of the facade.',
    items: ['Facade and material palette', 'Window and door schedules', 'Roof and solar integration', 'Detail drawings'],
    hint: 'Walls, glazing, roof and terrace',
  },
  {
    key: 'interior',
    name: 'Interior Design',
    line: 'Rooms designed to be lived in.',
    text: 'Layouts, joinery, lighting, finishes and furniture are planned room by room, together with the architecture rather than after it.',
    items: ['Space planning', 'Kitchen and joinery design', 'Lighting plan', 'Furniture and finish selection'],
    hint: 'The roof turns transparent to show the rooms',
  },
  {
    key: 'landscape',
    name: 'Landscape & Delivery',
    line: 'The last layer, then the keys.',
    text: 'Garden, pool, planting and lighting, photoreal visualisation, and site supervision all the way to handover.',
    items: ['Landscape and pool design', 'Planting and lighting plan', 'Photoreal visualisation', 'Site supervision and handover'],
    hint: 'Terrain, planting, pool and driveway',
  },
];

// Notes pinned to points on the model, visible while their step is on screen. pos = world metres.
export const CALLOUTS = [
  { phase: 1, pos: [7.7, 6.9, 5.7], text: 'Cantilevered upper volume', sub: '1.0 m overhang', from: 0.45 },
  { phase: 2, pos: [2.5, 3.3, 0], text: 'Concrete frame', sub: '300 mm columns on a ~5 m grid', from: 0.5 },
  { phase: 3, pos: [3, 5.2, 5.6], text: 'Timber-clad upper floor', sub: 'plaster below, stone side wall', from: 0.55 },
  { phase: 4, pos: [-3, 1.1, -1.5], text: 'Open-plan living', sub: 'living, dining, kitchen', from: 0.5 },
  { phase: 5, pos: [-7.5, 0.4, 8.7], text: '9 × 3.5 m pool', sub: 'timber deck, planting, path lights', from: 0.5 },
];
