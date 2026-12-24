import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorOf } from '../phx-digital-twin/adsb.js';
import { AIRLINES, titleOf, terminalOf, soldAs } from '../phx-digital-twin/data/runtime/airlines.js';

// Every passenger airline on the airport's own list, with the terminal it gives (read 24 December 2026).
const listed={
  WSN:['Advanced Air',3], AMX:['Aeroméxico',4], ACA:['Air Canada',3], AFR:['Air France',4], ASA:['Alaska Airlines',3],
  AAY:['Allegiant Air',3], AAL:['American Airlines',4], MXY:['Breeze Airways',3], BAW:['British Airways',4],
  CAL:['China Airlines',4], VTE:['Contour Airlines',4], CMP:['Copa Airlines',4], DAL:['Delta Air Lines',3],
  LYM:['Denver Air Connection',3], FFT:['Frontier Airlines',3], HAL:['Hawaiian Airlines',3], JAL:['Japan Airlines',4],
  JBU:['JetBlue',3], DLH:['Lufthansa',4], POE:['Porter Airlines',3], SWA:['Southwest Airlines',4],
  SJX:['STARLUX Airlines',4], SCX:['Sun Country Airlines',3], UAL:['United Airlines',3], VOI:['Volaris',4], WJA:['WestJet',4],
};
// Regional carriers that fly for one brand only, so its paint is right for all of their aircraft.
const oneBrand={ENY:'AAL',JIA:'AAL',PDT:'AAL',EDV:'DAL',ASH:'UAL',GJS:'UAL',QXE:'ASA',ROU:'ACA',JZA:'ACA',WEN:'WJA',SLI:'AMX'};

test('every airline that flies from Sky Harbor is named and has the terminal the airport gives',()=>{
  for(const [code,[name,terminal]] of Object.entries(listed)){
    assert.equal(operatorOf(code+'12','',false).name,name,code);
    assert.equal(terminalOf(code),terminal,code);
  }
});

test('no airline wears the paint of another airline',()=>{
  for(const code of Object.keys(AIRLINES)){
    const {liv}=operatorOf(code+'12','',false);
    const shared=['GEN','GA','EJA','MIL'].includes(liv);
    assert.ok(shared||liv===code||liv===oneBrand[code],code+' is painted as '+liv);
  }
});

test('an aircraft without a paint scheme carries its own name, and an unknown operator carries none',()=>{
  assert.equal(titleOf('AFR'),'Air France');
  assert.equal(titleOf('HAL'),'Hawaiian');
  assert.equal(titleOf('AAY'),'Allegiant');
  assert.equal(titleOf('DLH'),'Lufthansa');
  // SkyWest and Republic fly for several airlines at Phoenix. The feed does not say which.
  assert.equal(titleOf('SKW'),'SkyWest');
  assert.equal(titleOf('RPA'),'Republic');
  for(const code of Object.keys(AIRLINES))if(operatorOf(code+'12','',false).liv==='GEN')assert.ok(titleOf(code),code);
  for(const code of ['XYZ','GA','UNK','MIL'])assert.equal(titleOf(code),'');
});

test('the code on the ticket leads to the airline and to the regional carriers that fly for it',()=>{
  assert.deepEqual(soldAs('AAL'),['AA']);
  assert.deepEqual(soldAs('SWA'),['WN']);
  assert.ok(soldAs('ENY').includes('AA'));
  for(const brand of ['AA','DL','UA','AS'])assert.ok(soldAs('SKW').includes(brand),brand);
  assert.deepEqual(soldAs('GA'),[]);
});

test('the simulator parks each airline at the terminal the airport gives',()=>{
  const app=readFileSync(new URL('../phx-digital-twin/app.js',import.meta.url),'utf8');
  const rows=[...app.matchAll(/^ {2}([A-Z]{3}): \{ name: '[^']+'(?:, liv: '\w+')?, w: [\d.]+, area: '(\w+)'/gm)];
  const airlines=rows.filter(([,,area])=>/^[A-F]+$/.test(area));
  assert.ok(airlines.length>=13,'found '+airlines.length+' airlines in the simulator');
  for(const [,code,area] of airlines)assert.equal(/[EF]/.test(area)?3:4,terminalOf(code),code+' parks in area '+area);
});

import { fuselageTitle } from '../phx-digital-twin/data/runtime/airframe.js';

test('the lettering on the fuselage names the airline that operates the flight',()=>{
  const text=(paint,code)=>fuselageTitle(paint,code)[0];
  assert.equal(text('DAL','DAL'),'D E L T A');
  assert.equal(text('AAL','ENY'),'American');
  assert.equal(text('GEN','AFR'),'Air France');
  assert.equal(text('GEN','HAL'),'Hawaiian');
  assert.equal(text('GEN','XYZ'),'');
  assert.equal(text('GA','GA'),'');
  assert.equal(text('EJA','EJA'),'');
  // Two airlines on the same plain paint must not share lettering.
  assert.notEqual(text('GEN','AFR'),text('GEN','DLH'));
});
