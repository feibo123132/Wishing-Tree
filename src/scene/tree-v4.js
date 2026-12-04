const trunk = {
  id: 'heart',
  points: [[-2.65,-.18,.67],[-2.67,1.35,.65],[-2.58,3.05,.60],[-2.47,3.90,.56],
    [-2.38,4.82,.53],[-2.34,6.15,.44],[-2.39,7.37,.37],[-2.48,8.76,.32],
    [-2.43,10.28,.27],[-2.24,11.72,.22],[-2.10,13.08,.09],[-2.04,14.55,-.13],
    [-2.08,15.94,-.27],[-2.18,17.19,-.37],[-2.00,18.66,-.44],[-1.62,20.16,-.48]],
  radii: [.84,.75,.66,.617,.575,.53,.475,.423,.376,.321,.282,.238,.184,.127,.072,.013],
  fan: 9,
  layer: 'upper',
};

// Main boughs have individual planes and taper. Small shoots are generated along these curves.
const boughs = [
  {
    id: 'prayer', joint: 2, layer: 'low',
    points: [[-1.58,3.34,.96],[-.27,3.60,1.56],[1.36,3.81,2.31],[3.27,4.08,2.68],[5.03,4.41,2.40],[5.82,4.51,2.46]],
    radii: [.475,.420,.345,.265,.181,.085,.014], fan: 7, featuredMount: 1,
    mounts: [[.26,'ribbon'],[.36,'plaque'],[.44],[.57,'ribbon'],[.68,'plaque'],[.76],[.88,'ribbon']],
    spanMounts: [.63],
  },
  {
    id: 'western-bough', joint: 3, layer: 'low',
    points: [[-3.36,4.19,.81],[-4.61,4.50,1.28],[-6.08,4.76,1.63],[-7.73,5.02,1.39],[-9.03,5.22,1.89],[-9.72,5.46,2.30]],
    radii: [.393,.331,.276,.215,.146,.074,.012], fan: 7,
    mounts: [[.29,'plaque'],[.42,'ribbon'],[.55],[.71,'ribbon'],[.82],[.91,'ribbon']],
    spanMounts: [.61],
  },
  {
    id: 'south-bough', joint: 4, layer: 'low',
    points: [[-2.67,5.06,1.53],[-2.83,5.25,2.70],[-2.57,5.48,4.13],[-2.21,5.84,5.40],[-1.08,6.13,6.57]],
    radii: [.350,.302,.222,.158,.083,.013], fan: 6,
    mounts: [[.31,'plaque'],[.46,'ribbon'],[.54],[.70,'ribbon'],[.82,'paper'],[.90]],
    spanMounts: [.37,.59],
  },
  {
    id: 'northwest-bough', joint: 5, layer: 'middle',
    points: [[-3.23,6.44,-.56],[-4.61,6.68,-1.70],[-6.09,7.10,-2.70],[-7.86,7.56,-3.69],[-9.04,7.91,-4.19]],
    radii: [.320,.261,.196,.137,.063,.011], fan: 8,
    mounts: [[.35,'ribbon'],[.48,'plaque'],[.57],[.73,'ribbon'],[.86,'ribbon']],
    spanMounts: [.53],
  },
  {
    id: 'northeast-bough', joint: 6, layer: 'middle',
    points: [[-1.58,7.73,-.57],[-.24,8.15,-1.46],[1.21,8.44,-2.98],[2.98,8.67,-3.96],[4.69,9.01,-4.75]],
    radii: [.336,.292,.215,.144,.066,.013], fan: 8,
    mounts: [[.30,'plaque'],[.42,'ribbon'],[.52],[.66,'ribbon'],[.81,'bell'],[.90,'ribbon']],
    spanMounts: [.52],
  },
  {
    id: 'southwest-bough', joint: 7, layer: 'middle',
    points: [[-3.20,9.10,1.02],[-4.49,9.48,2.13],[-5.75,9.74,3.48],[-7.06,10.13,4.87],[-8.23,10.67,5.76]],
    radii: [.295,.251,.177,.120,.066,.011], fan: 8,
    mounts: [[.37,'ribbon'],[.53,'plaque'],[.66],[.80,'ribbon']],
  },
  {
    id: 'east-bough', joint: 8, layer: 'middle',
    points: [[-1.37,10.65,.40],[.06,11.03,.65],[1.79,11.68,1.18],[3.56,12.01,1.55],[5.32,12.57,2.17]],
    radii: [.277,.244,.197,.130,.064,.012], fan: 9,
    mounts: [[.35,'ribbon'],[.56,'ribbon'],[.71],[.84,'ribbon']],
  },
  {
    id: 'southeast-fan', joint: 8, layer: 'middle',
    points: [[-2.02,10.87,1.48],[-1.52,11.24,2.82],[-.36,11.62,4.13],[1.43,12.18,5.52],[2.84,12.43,6.26]],
    radii: [.197,.165,.127,.090,.041,.008], fan: 8,
  },
  {
    id: 'northern-spread', joint: 9, layer: 'upper',
    points: [[-2.56,12.56,-.74],[-3.28,13.89,-2.25],[-4.11,14.36,-3.94],[-4.53,15.28,-5.59],[-4.66,16.14,-6.58]],
    radii: [.237,.192,.150,.109,.056,.009], fan: 11,
  },
  {
    id: 'crown-west', joint: 10, layer: 'upper',
    points: [[-3.24,13.96,.29],[-4.48,14.74,.72],[-5.99,15.67,.94],[-7.56,16.33,.47],[-9.01,16.87,-.21]],
    radii: [.222,.195,.157,.111,.052,.009], fan: 11,
  },
  {
    id: 'crown-west-fan', joint: 10, layer: 'upper',
    points: [[-3.06,13.61,1.09],[-4.29,14.19,2.15],[-6.29,14.65,3.24],[-8.11,15.06,4.23],[-9.58,15.28,4.39]],
    radii: [.170,.152,.120,.085,.043,.008], fan: 10,
  },
  {
    id: 'crown-south', joint: 11, layer: 'upper',
    points: [[-1.63,15.34,.94],[-.80,16.21,2.29],[-.33,16.89,3.77],[.61,17.43,4.88],[1.45,17.70,5.64]],
    radii: [.190,.159,.128,.100,.051,.008], fan: 10,
  },
  {
    id: 'crown-east-fan', joint: 11, layer: 'upper',
    points: [[-.76,14.76,-.39],[.76,15.31,-.62],[2.73,15.72,-1.08],[4.42,16.04,-1.54],[6.21,16.18,-1.20]],
    radii: [.166,.142,.108,.073,.036,.008], fan: 10,
  },
  {
    id: 'crown-east', joint: 12, layer: 'upper',
    points: [[-.93,16.63,-.63],[.51,17.48,-1.42],[2.23,18.00,-2.37],[3.80,18.27,-2.57],[4.99,18.16,-2.03]],
    radii: [.158,.138,.111,.080,.038,.008], fan: 10,
  },
  {
    id: 'crown-crest', joint: 13, layer: 'upper',
    points: [[-2.94,17.98,.44],[-3.97,18.57,1.00],[-5.02,19.05,1.67],[-6.29,19.10,2.37]],
    radii: [.108,.092,.068,.041,.007], fan: 8,
  },
  {
    id: 'crown-back', joint: 14, layer: 'upper',
    points: [[-1.90,19.20,-1.43],[-1.52,19.54,-2.51],[-.78,19.67,-3.52],[.28,19.59,-4.18]],
    radii: [.063,.052,.042,.028,.006], fan: 7,
  },
];

export function fourthTreeProfile() {
  return [trunk, ...boughs.map(({ joint, points, mounts, ...bough }) => ({
    ...bough, parent: 0, points: [trunk.points[joint], ...points],
    mounts: mounts?.map(([along]) => along),
    decorations: mounts?.map(([, kind]) => kind),
    reservedMounts: mounts?.flatMap(([, kind], index) => kind ? [] : [index]),
  }))];
}

export const fourthRibbonSpans = [
  { from: 'prayer-span-01', to: 'south-bough-span-02', sag: .32, count: 8 },
  { from: 'western-bough-span-01', to: 'south-bough-span-01', sag: .51, count: 9 },
  { from: 'northwest-bough-span-01', to: 'northeast-bough-span-01', sag: .70, count: 11 },
];
