// One table for everything a visitor asks about an airline: its name, the code
// printed on the ticket, the terminal, and what to paint on the aircraft.
// Terminals: airline list on skyharbor.com, read 24 December 2026. Designators:
// FAA JO 7340.2 and the public-domain Virtual Radar Server standing data.
// Paint names a scheme in app.js. GEN is a plain white aircraft carrying the
// title in the last column, so no airline ever wears another airline's paint.
export const AIRLINES = {
  // code: [name, paint, ticket codes, terminal, title on a plain aircraft]
  AAL: ['American Airlines', 'AAL', 'AA', 4],
  ENY: ['Envoy Air (American Eagle)', 'AAL', 'AA', 4],
  JIA: ['PSA Airlines (American Eagle)', 'AAL', 'AA', 4],
  PDT: ['Piedmont Airlines (American Eagle)', 'AAL', 'AA', 4],
  SWA: ['Southwest Airlines', 'SWA', 'WN', 4],
  DAL: ['Delta Air Lines', 'DAL', 'DL', 3],
  EDV: ['Endeavor Air (Delta Connection)', 'DAL', 'DL', 3],
  UAL: ['United Airlines', 'UAL', 'UA', 3],
  ASH: ['Mesa Airlines (United Express)', 'UAL', 'UA', 3],
  GJS: ['GoJet Airlines (United Express)', 'UAL', 'UA', 3],
  ASA: ['Alaska Airlines', 'ASA', 'AS', 3],
  QXE: ['Horizon Air', 'ASA', 'AS', 3],
  FFT: ['Frontier Airlines', 'FFT', 'F9', 3],
  JBU: ['JetBlue', 'JBU', 'B6', 3],
  SCX: ['Sun Country Airlines', 'SCX', 'SY', 3],
  NKS: ['Spirit Airlines', 'NKS', 'NK', 3],
  ACA: ['Air Canada', 'ACA', 'AC', 3],
  ROU: ['Air Canada Rouge', 'ACA', 'AC', 3],
  JZA: ['Air Canada Express (Jazz)', 'ACA', 'AC', 3],
  WJA: ['WestJet', 'WJA', 'WS', 4],
  WEN: ['WestJet Encore', 'WJA', 'WS', 4],
  AMX: ['Aeroméxico', 'AMX', 'AM', 4],
  SLI: ['Aeroméxico Connect', 'AMX', 'AM', 4],
  VOI: ['Volaris', 'VOI', 'Y4', 4],
  BAW: ['British Airways', 'BAW', 'BA', 4],
  // These two fly for several airlines at Phoenix, in those airlines' colors.
  // The feed gives the operator only, so show the operator.
  SKW: ['SkyWest Airlines', 'GEN', 'AA DL UA AS', null, 'SkyWest'],
  RPA: ['Republic Airways', 'GEN', 'AA DL UA', null, 'Republic'],
  AAY: ['Allegiant Air', 'GEN', 'G4', 3, 'Allegiant'],
  AFR: ['Air France', 'GEN', 'AF', 4, 'Air France'],
  CAL: ['China Airlines', 'GEN', 'CI', 4, 'China Airlines'],
  CFG: ['Condor', 'GEN', 'DE', 4, 'Condor'],
  CMP: ['Copa Airlines', 'GEN', 'CM', 4, 'Copa Airlines'],
  DLH: ['Lufthansa', 'GEN', 'LH', 4, 'Lufthansa'],
  HAL: ['Hawaiian Airlines', 'GEN', 'HA', 3, 'Hawaiian'],
  JAL: ['Japan Airlines', 'GEN', 'JL', 4, 'Japan Airlines'],
  LYM: ['Denver Air Connection', 'GEN', '', 3, 'Denver Air'],
  MXY: ['Breeze Airways', 'GEN', 'MX', 3, 'Breeze'],
  POE: ['Porter Airlines', 'GEN', 'PD', 3, 'Porter'],
  SJX: ['STARLUX Airlines', 'GEN', 'JX', 4, 'STARLUX'],
  VTE: ['Contour Airlines', 'GEN', 'LF', 4, 'Contour'],
  WSN: ['Advanced Air', 'GEN', '', 3, 'Advanced Air'],
  VIV: ['Viva', 'GEN', 'VB', null, 'Viva'],
  JSX: ['JSX', 'GEN', 'XE', null, 'JSX'],
  FDX: ['FedEx', 'FDX'],
  UPS: ['UPS Airlines', 'UPS'],
  GTI: ['Atlas Air', 'GEN', '', null, 'Atlas Air'],
  ABX: ['ABX Air', 'GEN', '', null, 'ABX Air'],
  ATN: ['Air Transport International', 'GEN', '', null, 'ATI'],
  PAC: ['Polar Air Cargo', 'GEN', '', null, 'Polar'],
  AJT: ['Amerijet', 'GEN', '', null, 'Amerijet'],
  SOO: ['Southern Air', 'GEN', '', null, 'Southern Air'],
  AMF: ['Ameriflight', 'GEN', '', null, 'Ameriflight'],
  EJA: ['NetJets', 'EJA'], LXJ: ['Flexjet', 'EJA'], EJM: ['Executive Jet Management', 'EJA'],
  VJA: ['Vista America', 'EJA'], JTL: ['Jet Linx', 'EJA'], WUP: ['Wheels Up', 'EJA'],
  TWY: ['Solairus Aviation', 'EJA'], KOW: ['Baker Aviation', 'EJA'],
  RCH: ['US Air Force (Air Mobility Command)', 'MIL'], CNV: ['US Navy', 'MIL'], PAT: ['US Army', 'MIL'],
  // Flight schools that fill the sky around Phoenix on a clear morning.
  VAR: ['United Aviate Academy', 'GA'], NDU: ['University of North Dakota', 'GA'],
  OXF: ['Oxford Aviation Academy', 'GA'], CXK: ['ATP Flight School', 'GA'],
};

const row = code => Object.hasOwn(AIRLINES,code) ? AIRLINES[code] : [];
export const titleOf = code => row(code)[4] ?? '';
export const terminalOf = code => row(code)[3] ?? null;
export const soldAs = code => row(code)[2]?.split(' ').filter(Boolean) ?? [];
// Airlines and cargo carriers. Private jets, the military and flight schools use many airports here.
export const scheduled = code => row(code).length>0 && !['EJA','MIL','GA'].includes(row(code)[1]);
export const ticketCodes = new Set(Object.keys(AIRLINES).flatMap(soldAs));
