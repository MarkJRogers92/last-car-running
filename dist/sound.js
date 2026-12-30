(function(root){
'use strict';
// The portable HTML carries the same opt-in samples as data URLs.
const driverLine=key=>/^vo-(grudge|duel|crown|returning|win)\d+$/.test(key);
const workerUrl=root.document?.currentScript?.src;
const cuts={
 fareRush:['sfx-fare','boost',.58],tiltRebound:['sfx-kickback','bank',.82],crossingGuard:['sfx-crossing','scrape',.67],
 respawn:['sfx-reentry','revive',.56],payback:['sfx-payback','collect',.85],crownWon:['sfx-crown','charged',.9],showdown:['sfx-showdown','ko',.72]
};
// One preset per venue, plus the special match themes and the closing song.
const station=[
 ['fm-mall','Closing Time','Synthwave','Mall After Midnight'],
 ['fm-ironworks','Cold Forged','Industrial rock','Ironworks'],
 ['fm-pier','Saltwater Static','Drum & bass','Blackwater Pier'],
 ['fm-drivein','Channel 87','Surf breaks','Dead Air Drive-In'],
 ['fm-suburbs','Porch Lights','Darksynth','Hillcrest'],
 ['fm-fossil','Extinction Event','Speed metal','Fossil Falls'],
 ['fm-airport','Final Boarding','Big beat','Redeye Airport'],
 ['fm-sprint','Split Second','Synth rock','Night Sprint'],
 ['fm-boss','Dead Weight','Industrial metal','Boss Rush'],
 ['bgm-grudge','Meter Running','Electro rock','Bad Blood'],
 ['bgm-duel','Last Two Standing','Breakbeat','Final two'],
 ['signal-deciding','Rubber Match','Industrial metal','Tied series'],
 ['signal-callout','Cut the Line','Hard rock','Call-out'],
 ['signal-laststop','Last Stop','Darksynth','Bus 13'],
 ['night-overtime','Bent Halo','Industrial metal','Deciding duel'],
 ['night-press','Hard Copy','Electro rock','Wreck of the Night']
].map(([key,title,style,place])=>({key,title,style,place}));
const showSounds={mall:'bowl',ironworks:'crane',pier:'wheel',drivein:'saucer',suburbs:'twister',fossil:'eruption',airport:'landing'};
// Recordings that only some matches need, each with the sound that stands in
// for it until it has loaded: [recording, stand-in, level].
const field={
 jetblast:['fm-sfx-jetblast','furnace',.92],touchdown:['fm-sfx-touchdown','slam',.95],gust:['fm-sfx-gust','whoosh',.58]
};
const specials=['sidecut','tow','confetti','hairpin'];
const levels={
 sidecut:.53,tow:.72,confetti:.67,hairpin:.63,emp:.65,afterburn:.73,riptide:.7,crossfire:.67,
 repair:.46,breaker:.68,shield:.46,scatterFire:.56,seekerFire:.6,mortarFire:.67,remotePlant:.47,mineDrop:.48,cloak:.55,blowoff:.31
};
const fmSample=name=>'fm-sfx-'+(name==='emp'?'pulse':name);
const radio=new Set(['bgm-duel','bgm-grudge',...Object.values(cuts).map(c=>c[0])]);
const nightUrl=key=>key.startsWith('vo-night-')?'night/vo-'+key.slice(9)+'.mp3?v=77':key.startsWith('night-')?'night/'+key.slice(6)+'.mp3?v=77':null;
const trackUrl=key=>root.LCRTracks?.[key]||nightUrl(key)||(key.startsWith('signal-')?'signal/'+key.slice(7)+'.mp3?v=76':key.startsWith('vo-air-')?'signal/vo-'+key.slice(7)+'.mp3?v=76':key.startsWith('fm-')?'fm/'+key.slice(3)+'.mp3?v=75':radio.has(key)||/^vo-rematch\d+$/.test(key)?'radio/'+key+'.mp3?v=74':legacyUrl(key));
const legacyUrl=key=>(driverLine(key)?'drivers/'+key+'.mp3?v=73':'audio/'+key+'.mp3?v=34');
// Start Hz, end Hz, length, waveform, level. Mechanical transients use
// the same short filtered noise buffer, created only after Sound is pressed.
const cues={
 tear:[480,83,.38,'sawtooth',.09],scrape:[1190,740,.15,'triangle',.048],
 airdrop:[510,1050,.48,'sine',.16],smash:[168,39,.28,'triangle',.17],landed:[170,64,.3,'triangle',.16],
 fire:[167,55,.105,'triangle',.105],ram:[106,28,.25,'triangle',.22],wreck:[94,27,.61,'triangle',.26],
 hit:[487,172,.105,'triangle',.095],finish:[232,512,.185,'sine',.12],incoming:[131,58,.16,'triangle',.105],
 route:[132,33,.33,'triangle',.175],cover:[142,55,.21,'triangle',.15],supply:[192,67,.16,'triangle',.1],
 repair:[380,670,.24,'sine',.11],weapon:[288,575,.16,'triangle',.102],special:[275,126,.25,'triangle',.095],
 change:[420,610,.065,'triangle',.09],launch:[105,345,.35,'triangle',.12],land:[88,27,.18,'triangle',.2],
 seeker:[320,982,.23,'sine',.11],scatter:[540,735,.14,'triangle',.11],boost:[130,545,.18,'triangle',.11],
 charged:[462,932,.21,'triangle',.11],breaker:[293,38,.32,'sawtooth',.079],lock:[716,878,.1,'sine',.077],
 acquired:[1050,1720,.12,'sine',.092],bankHit:[2710,940,.19,'triangle',.09],
 seekerFire:[360,76,.38,'triangle',.13],scatterFire:[133,44,.24,'triangle',.2],backdrop:[234,58,.24,'triangle',.115],
 freezeFire:[920,340,.22,'sine',.12],freezeHit:[1180,220,.36,'triangle',.14],
 shield:[210,560,.26,'sine',.12],shieldHit:[510,280,.14,'triangle',.11],
 napalmFire:[220,62,.34,'sawtooth',.09],burn:[165,95,.22,'sawtooth',.05],
 mortarFire:[142,38,.40,'triangle',.19],blast:[84,22,.56,'triangle',.27],
 mineDrop:[260,115,.16,'triangle',.11],ko:[180,46,.52,'triangle',.22],
 rail:[420,1080,.2,'sine',.12],railFire:[1480,190,.3,'sawtooth',.14],
 overdrive:[310,980,.42,'triangle',.15],emp:[680,82,.38,'sine',.18],
 riptide:[385,58,.51,'sine',.19],crossfire:[148,46,.38,'sawtooth',.17],
 afterburn:[120,380,.44,'sawtooth',.14],slag:[155,48,.34,'sawtooth',.1],
 lightning:[2100,120,.32,'sawtooth',.16],doubleKill:[440,880,.36,'sine',.15],
 hop:[180,490,.19,'triangle',.13],rearFire:[210,72,.16,'sawtooth',.12],
 cloak:[520,210,.32,'sine',.12],juggernaut:[95,290,.38,'sawtooth',.14],
 ambush:[280,960,.28,'triangle',.15],boss:[110,48,.52,'sawtooth',.16],
 remote:[380,690,.16,'triangle',.11],remotePlant:[220,340,.14,'square',.1],remoteDet:[850,155,.1,'triangle',.13],
 slam:[88,26,.34,'triangle',.24],setpiece:[150,36,.62,'sawtooth',.25],
 bossMark:[1240,620,.3,'sine',.1],bossStoke:[70,210,.7,'sawtooth',.12],furnace:[120,30,.6,'sawtooth',.2],bossRage:[90,320,.6,'sawtooth',.17],bossBroken:[900,240,.4,'triangle',.13],
 nova:[240,60,.5,'triangle',.22],livewire:[1900,240,.24,'sawtooth',.12],wingman:[620,240,.08,'triangle',.05],rare:[440,1320,.6,'sine',.14],rewind:[900,140,.45,'sawtooth',.06],
 waveClear:[330,780,.42,'sine',.15],waveStart:[180,440,.28,'triangle',.13],
 showWarn:[330,520,.8,'triangle',.16],showStart:[70,30,.9,'triangle',.2],quake:[52,34,.9,'triangle',.12],hum:[150,190,.8,'sine',.1],
 napalm:[250,470,.18,'triangle',.11],mortar:[205,400,.2,'triangle',.11],bank:[620,1150,.12,'triangle',.11],surge:[90,240,.2,'triangle',.08],collect:[660,1320,.24,'sine',.12],revive:[330,880,.4,'sine',.14],draft:[130,545,.2,'triangle',.1],
 container:[110,30,.6,'triangle',.25],bowled:[190,48,.4,'triangle',.24],beamed:[240,900,.5,'sine',.14],twisted:[420,90,.5,'triangle',.18],
 returnSeeker:[320,1850,.19,'triangle',.14],gateAhead:[580,1040,.22,'sine',.12],gateBehind:[360,210,.22,'triangle',.11],
 countFlip:[1150,780,.04,'triangle',.05],signOn:[120,120,.16,'sawtooth',.02],signLine:[1500,1200,.02,'triangle',.025],signPress:[210,95,.07,'triangle',.08],
 blowoff:[2800,620,.26,'triangle',.08],whoosh:[480,190,.34,'sine',.11],lowArmor:[260,180,.18,'sine',.09],
 medalGold:[523,1046,.42,'sine',.14],sprintGo:[440,880,.26,'triangle',.13],
 shatter:[1620,240,.34,'triangle',.17],tide:[190,52,.58,'sine',.21],
 hornAir:[392,392,.44,'sawtooth',.14],hornKlaxon:[620,420,.36,'square',.11],hornMuscle:[330,330,.42,'sawtooth',.13],hornOrgan:[220,220,.55,'triangle',.13],hornSurf:[587,784,.36,'sine',.12],
 wings:[420,180,.32,'triangle',.045],gull:[1380,920,.38,'sine',.045],crow:[540,410,.28,'sawtooth',.04],bird:[2150,2650,.18,'sine',.04],hawk:[2200,1520,.42,'sine',.04]
};
const texture={
 tear:[5700,340,.52,.29],scrape:[4800,1600,.26,.18],
 smash:[4100,520,.33,.25],landed:[1200,145,.27,.17],
 fire:[1850,480,.093,.155],scatterFire:[3250,450,.22,.235],seekerFire:[5200,750,.39,.157],
 breaker:[3290,164,.34,.21],wreck:[1680,165,.83,.35],ram:[2390,234,.28,.30],land:[935,180,.19,.21],
 cover:[3340,671,.24,.21],route:[5620,530,.41,.27],backdrop:[4210,890,.31,.19],
 supply:[2980,975,.15,.15],incoming:[1660,328,.17,.125],launch:[145,1700,.29,.125],special:[2410,465,.26,.093],
 freezeFire:[4200,1100,.24,.15],freezeHit:[5400,1600,.34,.18],shield:[2600,900,.28,.12],
 napalmFire:[2400,320,.38,.23],mortarFire:[1400,190,.42,.29],blast:[1250,120,.68,.36],ko:[1900,180,.55,.26],
 railFire:[5600,640,.34,.24],emp:[3800,320,.44,.28],riptide:[7400,350,.56,.28],crossfire:[3900,215,.45,.32],afterburn:[2200,260,.45,.24],lightning:[6200,480,.36,.28],slag:[1100,220,.36,.22],
 hop:[1400,420,.2,.14],rearFire:[2600,480,.18,.18],cloak:[1800,600,.32,.14],juggernaut:[980,220,.38,.22],ambush:[3400,720,.26,.22],
 furnace:[2600,140,.7,.34],nova:[3200,240,.5,.3],livewire:[5800,900,.24,.2],bossRage:[900,160,.6,.24],
 remoteDet:[1600,110,.64,.36],slam:[1100,130,.36,.28],setpiece:[2200,160,.7,.34]
};
const sampleMap={blast:'sfx-explode',wreck:'sfx-explode',ram:'sfx-ram',railFire:'sfx-rail',emp:'sfx-emp',freezeHit:'sfx-freeze',smash:'sfx-smash',land:'sfx-drop',landed:'sfx-drop',bossMark:'sfx-mark',bossStoke:'sfx-stoke',furnace:'sfx-furnace',rare:'sfx-rare',rewind:'sfx-rewind'};
// The big sounds are composed once, when Sound is first turned on, and then
// played back like recordings: layers of noise, a falling thump and ringing
// metal. Two channels of samples each, at a rate every browser accepts.
const RATE=32000;
// Browsers turn a limited signal back up; this undoes it for ordinary sounds.
const TRIM=.6;
const sheets=[['boom',1],['wreck',5],['crunch',9],['boom2',3],['crunch2',14],['blaze',21],['shot',41],['shot2',43],...'surge tick thwack grab mend spool drop rocket spread flamer tube zap pierce bank frost crack guard clink arm plant pulse jet ramp jetburn power veil armor crate splinter shutter chime ping tap fall fanfare clear horn sizzle gush thunder grind shear whistle flap buzz letter switch'.split(' ').map((k,i)=>[k,45+2*i]),['siren',31],['quake',33],['hum',35],['pins',37],['blowoff',161],['whoosh',163],['lowwarn',165],['medal',167],['sgo',169],['shatter',171],['tidal',173],['hornAir',175],['hornKlaxon',177],['hornMuscle',179],['hornOrgan',181],['hornSurf',183],['skip',185],['acquire',187],['trigger',189],['windBed',191],['rainBed',193],['surfBed',195],['nightBed',197],['humBed',199],['wings',201],['gull',203],['crow',205],['bird',207],['hawk',209],['deflect',211]];
const sheetPriority=['buzz','flap','switch','letter','shot','shot2','boom','boom2','crunch','crunch2','tick','thwack','surge','spool','guard','grab','mend','tap','wreck','blaze','bank','skip','rocket','spread','tube','zap','flamer','plant','acquire','pierce','trigger'];
const coreSamples=['sfx-explode','sfx-ram','sfx-rail','sfx-emp','sfx-freeze','sfx-smash','sfx-drop','vo-start','vo-wreck','vo-double','vo-win'];
const voicePriority=name=>/^(air-down|air-up|warden|surveyor|kiln|win|duel|double)/.test(name)?3:/^(grudge|crown|returning|wreck)/.test(name)?2:1;
const loud={blast:'boom',furnace:'boom',wreck:'wreck',setpiece:'wreck',ram:'crunch',slam:'crunch',showWarn:'siren',quake:'quake',showStart:'quake',hum:'hum',beamed:'hum',container:'wreck',bowled:'pins',twisted:'crunch'};
// Everything shorter: [sound, speed, volume]. The volumes come from measured
// loudness, against a close explosion: the gun you fire all match sits 11 dB
// under it, single shots 5 to 7, pickups 10, menu taps 18.
const voices={
 fire:['shot',1,.46],bank:['bank',1,.73],rearFire:['shot',.82,.56],wingman:['shot',1.5,.24],breaker:['pierce',1,.57],
 seekerFire:['rocket',1,.76],scatterFire:['spread',1,.67],napalmFire:['flamer',1,.82],mortarFire:['tube',1,.69],railFire:['zap',1,.59],livewire:['zap',1.35,.36],
 freezeFire:['frost',1,.52],freezeHit:['crack',1,.9],shield:['guard',1,.45],shieldHit:['clink',1,.63],mineDrop:['arm',1,.63],remotePlant:['plant',1,.83],
 bankHit:['skip',1,.47],acquired:['acquire',1,.32],remoteDet:['trigger',1,.73],
 emp:['pulse',1,.54],nova:['pulse',1.3,.46],lightning:['thunder',1,.69],slag:['gush',1,.58],
 hop:['jet',1,.5],boost:['spool',1,.52],draft:['spool',.88,.52],surge:['surge',1,.39],launch:['ramp',1,.51],land:['drop',1,.61],landed:['drop',.86,.55],afterburn:['jetburn',1,.72],riptide:['gush',.8,.62],crossfire:['flamer',1.14,.68],special:['surge',.86,.55],
 overdrive:['power',1,.55],cloak:['veil',1,.44],juggernaut:['armor',1,.57],
 weapon:['grab',1,.67],seeker:['grab',1.06,.67],scatter:['grab',.944,.67],napalm:['grab',.89,.67],mortar:['grab',.84,.67],rail:['grab',1.122,.67],remote:['grab',1.189,.67],
 repair:['mend',1,.53],revive:['mend',.75,.62],supply:['crate',1,.61],airdrop:['whistle',1,.41],
 smash:['splinter',1,.62],cover:['splinter',.86,.56],backdrop:['splinter',.74,.6],route:['shutter',1,.72],scrape:['grind',1,.39],tear:['shear',1,.57],
 charged:['chime',1,.4],collect:['chime',1.122,.4],rare:['chime',.75,.45],lock:['ping',1,.25],change:['tap',1,.49],
 hit:['tick',1,.65],incoming:['thwack',1,.66],finish:['fall',1.26,.36],ko:['fall',1,.52],doubleKill:['fanfare',1,.52],
 waveClear:['clear',1,.54],waveStart:['horn',1,.48],boss:['horn',.75,.55],bossRage:['horn',.89,.55],ambush:['horn',1.5,.36],
 bossMark:['ping',.63,.3],bossStoke:['jetburn',.7,.5],bossBroken:['crack',.8,.8],burn:['sizzle',1,.5],rewind:['veil',1.8,.2],
 returnSeeker:['deflect',1,.64],gateAhead:['chime',1.15,.45],gateBehind:['ping',.68,.38],
 countFlip:['flap',1,.5],signOn:['buzz',1,.21],signLine:['letter',1,.2],signPress:['switch',1,.38],
 blowoff:['blowoff',1,.32],whoosh:['whoosh',1,.46],lowArmor:['lowwarn',1,.24],
 medalGold:['medal',1,.5],sprintGo:['sgo',1,.46],
 shatter:['shatter',1,.62],tide:['tidal',1,.72],
 hornAir:['hornAir',1,.45],hornKlaxon:['hornKlaxon',1,.42],hornMuscle:['hornMuscle',1,.44],hornOrgan:['hornOrgan',1,.45],hornSurf:['hornSurf',1,.42],
 wings:['wings',1,.34],gull:['gull',1,.28],crow:['crow',1,.26],bird:['bird',1,.24],hawk:['hawk',1,.24]
};
// Old effects remain available before decoding and on audio-limited devices.
for(const [name,[,fallback]] of Object.entries(cuts)){
 cues[name]=cues[fallback];voices[name]=voices[fallback];
}
for(const [name,[,fallback]] of Object.entries(field)){
 cues[name]=cues[fallback];
 if(voices[fallback])voices[name]=voices[fallback];else loud[name]=loud[fallback];
}
for(const name of specials){cues[name]=cues.special;voices[name]=voices.special;}
for(const name of Object.values(showSounds)){cues[name]=cues.showStart;loud[name]=loud.showStart;}
// If a night recording is unavailable, keep the warning and contact cues
// audible through the same local sound bank used by the other arenas.
const nightBackup={
 head:'ram',side:'slam',shear:'smash',air:'land',wall:'ram',roof:'landed',glass:'shatter',drag:'hit',roll:'slam',
 mall:'smash',fossil:'quake',drivein:'setpiece',ironworks:'slam',suburbs:'smash',pier:'tide',airport:'setpiece',
 strain:'showWarn',camera:'change',arena:'showStart',chain:'blast'
};
for(const [name,backup] of Object.entries(nightBackup)){
 cues[name]=cues[backup];
 if(voices[backup])voices[name]=voices[backup];else loud[name]=loud[backup];
}
// Notes stay in tune; every other sound is a little different each time.
const tuned=new Set(['grab','mend','chime','ping','power','veil','armor','fanfare','clear','fall','horn','buzz','acquire','trigger','plant']);
// How far off each can still be heard; everything else fades out by 790.
const reach={jetblast:1000,touchdown:3000,blast:2100,remoteDet:570,furnace:1700,wreck:2400,setpiece:2400,slam:1300,ram:900,quake:2600,showStart:4000,hum:1500,container:1900,bowled:1300,beamed:900,twisted:900,fire:560,bank:760,bankHit:900,rearFire:560,lightning:1500,wings:720,gull:1100,crow:950,bird:720,hawk:1400};
// Everything shorter is written down as layers: [length, drive, ...layers].
// n noise   start, rise, fade, from Hz, to Hz, level, ring (0 = soft), glide, flutter Hz
// t tone    start, rise, fade, from Hz, to Hz, level, grit, glide, flutter Hz
// c metal   start, size, level, side        w wood   start, Hz, level, side
// k crackle start, rise, fade, pops a second, Hz, level
const recipes={
 // Guns. Keep the attacks short and leave a different tail on each launch.
 skip:[.39,1.2,['c',0,.23,.3],['n',0,.001,.025,7800,2200,.62],['t',.006,.002,.073,2810,740,.48,0,.085],['t',.023,.002,.095,1760,650,.23,0,.084,28]],
 acquire:[.25,1.1,['t',0,.002,.025,930,1010,.45],['t',.064,.002,.044,1560,1600,.54],['n',.064,.001,.008,6600,2500,.18]],
 trigger:[.27,1.4,['c',0,.36,.38],['t',0,.001,.029,460,86,.73,1,.008],['n',.022,.001,.028,7800,1800,.7],['t',.02,.002,.039,1780,430,.34,0,.024]],
 shot:[.42,1.5,['n',0,.0004,.006,12000,6000,1],['n',0,.001,.045,4200,500,1.1],['t',0,.001,.06,210,58,1.1,1.5,.02],['c',.004,.4,.09],['n',.02,.01,.11,900,250,.3]],
 bank:[.62,1.4,['n',0,.0004,.006,12000,6000,.8],['n',0,.001,.04,3800,600,.8],['t',0,.001,.05,230,70,.9,1.2,.02],['t',.012,.004,.13,2500,1150,.3,0,.12,31],['c',.01,.3,.2]],
 rocket:[1.2,1.4,['t',0,.001,.055,150,48,1,1,.02],['n',0,.001,.03,5200,1200,.8],['n',.03,.05,.3,600,3000,1,1,.14],['n',.03,.04,.4,1500,380,.9],['t',.03,.05,.3,96,70,.35,2,.2,23],['t',.038,.064,.17,280,1190,.28,.8,.18],['n',.05,.042,.17,680,3300,.32,4,.21]],
 spread:[.85,1.8,['n',0,.0004,.009,12000,5000,1.2],['n',0,.001,.09,5200,380,1.5],['t',0,.001,.1,150,40,1.3,1,.03],['n',.05,.03,.15,1100,200,.5],['n',.036,.001,.03,8000,1400,.8],['n',.071,.001,.04,7200,1200,.68],['c',.18,.46,.31,-.3],['c',.25,.32,.42,.3]],
 flamer:[1.1,1.3,['t',0,.001,.05,130,52,.9,1,.02],['n',.02,.05,.3,500,1700,1,.6,.12,17],['n',.02,.05,.32,3000,500,.8,0,.2,13],['k',.05,.05,.3,105,3700,.72],['n',.08,.05,.22,260,1300,.55,1.4,.25,11]],
 tube:[.8,1.4,['t',0,.002,.12,240,62,1.3,1,.035],['t',0,.002,.08,470,130,.4,0,.035],['n',0,.001,.02,2600,600,.7],['n',.005,.004,.15,700,180,.9,2],['c',.006,.9,.1],['t',.024,.004,.17,116,69,.5,.8,.18],['t',.11,.018,.13,680,260,.24,0,.23]],
 zap:[1,1.6,['n',0,.0004,.02,12000,6000,1],['t',0,.001,.14,3200,180,.6,2.5,.05],['t',0,.001,.22,1610,90,.45,2.5,.07],['n',0,.002,.11,6000,900,.8],['t',0,.002,.14,125,40,1,1,.04],['k',.03,.01,.22,110,4800,.6],['t',.018,.002,.09,4500,590,.29,0,.04],['n',.17,.002,.07,9600,2700,.31,2]],
 pierce:[.95,1.6,['t',0,.001,.17,420,45,1.1,2,.045],['n',0,.001,.12,7000,300,1.1],['c',.008,.5,.26],['c',.05,.22,.14,-.5],['c',.09,.2,.12,.5],['c',.15,.2,.08]],
 // Energy
 frost:[.85,1.2,['n',0,.01,.16,5200,2600,.9,3],['t',0,.004,.2,1760,1320,.26,0,.16],['t',.01,.004,.16,2640,1980,.2,0,.16,11],['t',.02,.004,.14,3960,2970,.1],['n',0,.002,.05,2500,800,.5],['t',0,.001,.05,170,75,.7,1,.03]],
 crack:[1,1.3,['n',0,.0004,.01,12000,7000,1],['k',0,.001,.16,150,5200,.9],['c',0,.25,.34],['c',.04,.2,.26,-.5],['c',.09,.22,.22,.5],['c',.17,.18,.12],['t',.01,.002,.3,2093,2093,.1],['t',.01,.002,.26,3136,3136,.07],['t',0,.001,.06,140,58,.9,1,.03]],
 // A short metal catch, then a burst of exhaust moving away.
 deflect:[.55,1.24,['c',0,.24,.46],['t',0,.001,.056,320,87,.85,.85,.018],['n',.002,.001,.043,7300,1200,.72],
  ['t',.013,.002,.125,870,2490,.35,.35,.072],['n',.018,.025,.18,490,4550,.76,1.7,.104],['t',.046,.015,.15,388,83,.42,1,.115]],
 guard:[1.05,1.2,['t',0,.1,.28,180,360,.55,1.2,.12],['t',0,.1,.28,270,540,.38,1,.12],['t',.03,.12,.32,720,1080,.16,0,.14,9],['n',0,.12,.2,800,3800,.6,1.5,.15],['t',0,.002,.06,95,60,.7,1]],
 clink:[.65,1.2,['n',0,.0004,.018,7000,2500,.8],['t',0,.001,.15,1180,1180,.5],['t',0,.001,.11,1874,1874,.36],['t',0,.001,.07,2790,2790,.24],['t',0,.001,.05,250,115,.8,1,.03]],
 arm:[.55,1.3,['c',0,.5,.4],['t',0,.001,.04,165,70,1,1,.02],['t',.17,.002,.03,1900,1900,.34],['t',.29,.002,.045,1900,1900,.36]],
 plant:[.5,1.3,['c',0,.35,.45],['n',0,.001,.02,3000,1200,.6],['t',0,.001,.03,190,90,.7,1,.02],['t',.11,.002,.039,1240,1240,.54],['t',.22,.002,.06,2070,2070,.47]],
 pulse:[1.6,1.5,['t',0,.002,.34,330,34,1.2,1.5,.09],['n',0,.002,.08,8000,600,.9],['k',.04,.04,.34,95,4200,.6],['t',.04,.04,.4,880,110,.22,1,.2,19]],
 // Movement
 jet:[.6,1.3,['n',0,.004,.1,1200,3800,1,.8,.08],['n',0,.002,.03,5000,1500,.6],['t',0,.003,.09,90,250,.8,1,.08]],
 spool:[1.05,1.3,['n',0,.05,.24,500,2700,1,1.2,.2],['t',0,.04,.26,120,430,.5,2,.2],['t',.04,.08,.22,900,2200,.12,0,.2],['t',0,.002,.05,110,55,.7,1]],
 surge:[.8,1.3,['n',0,.02,.16,700,2400,1,.9,.1],['n',0,.002,.035,3600,1200,.5],['t',0,.003,.1,68,120,.9,1.5,.08]],
 ramp:[.95,1.3,['t',0,.002,.06,115,50,.8,1],['c',.008,.8,.1],['n',.02,.06,.25,500,2400,.9,.9,.2],['t',.02,.05,.2,150,330,.25,1,.2]],
 drop:[.75,1.5,['t',0,.002,.09,108,42,1.3,1,.04],['n',0,.001,.05,1400,260,1],['c',.02,1.2,.17,-.3],['c',.1,.8,.09,.4],['t',.12,.003,.06,86,46,.45,1]],
 jetburn:[1.5,1.5,['t',0,.002,.1,92,42,1.1,1,.05],['n',0,.002,.05,6000,1200,.8],['n',.01,.05,.42,900,1900,1,.7,.2,27],['t',.01,.05,.42,130,205,.35,3,.3,31]],
 // Power-ups
 power:[1.65,1.3,['t',0,.26,.16,110,440,.4,2.5,.36],['t',0,.26,.16,165,660,.28,1.5,.36],['n',0,.3,.1,600,5000,.4,1.4,.4],['t',.42,.002,.12,145,48,1.1,1,.04],['n',.42,.001,.1,5000,900,.5],['t',.42,.004,.3,440,440,.26,1.2],['t',.42,.004,.3,554.4,554.4,.2,1.2],['t',.42,.004,.3,659.3,659.3,.2,1.2],['t',.42,.004,.34,880,880,.14]],
 veil:[1.35,1.2,['n',0,.2,.22,5000,500,.8,2,.35],['t',0,.08,.34,880,220,.26,0,.3,7],['t',0,.08,.34,1318.5,330,.2,0,.3,7],['t',.1,.25,.28,110,82,.6,1]],
 armor:[1.35,1.6,['c',0,1.6,.36],['c',.14,1.3,.32,.4],['c',.3,1.9,.42,-.3],['t',.3,.002,.15,82,38,1.4,1,.05],['t',.3,.04,.36,65.4,65.4,.4,4],['t',.3,.04,.36,98,98,.28,4]],
 // Pickups and notices
 grab:[.6,1.2,['c',0,.28,.34,-.2],['n',0,.0004,.012,6000,3000,.4],['c',.075,.34,.42,.2],['n',.075,.0004,.016,5000,2200,.5],['t',.09,.003,.08,587.3,587.3,.4,.6],['t',.15,.003,.13,880,880,.44,.6],['t',.15,.003,.1,1760,1760,.1]],
 mend:[1.05,1.2,['c',0,.2,.24],['c',.05,.2,.24,.3],['c',.1,.2,.26,-.3],['t',.12,.004,.18,523.3,523.3,.34,.6],['t',.2,.004,.18,659.3,659.3,.34,.6],['t',.28,.004,.26,784,784,.4,.6],['t',.28,.004,.2,1568,1568,.1],['n',.1,.1,.15,2000,5000,.14,1.5]],
 crate:[.7,1.4,['n',0,.001,.03,2600,500,1],['t',0,.001,.05,150,66,.8,1,.03],['w',.004,760,.6,-.4],['w',.03,980,.5,.5],['w',.075,640,.45,.1],['w',.13,1120,.3,-.6],['w',.2,860,.22,.6],['c',.05,.4,.12]],
 splinter:[1.1,1.6,['n',0,.001,.06,4200,520,1.2],['t',0,.001,.08,125,48,1,1,.04],['w',.003,700,.7,-.5],['w',.02,1040,.6,.5],['w',.05,820,.6,0],['w',.1,600,.5,.6],['w',.16,1240,.4,-.6],['w',.24,900,.3,.3],['w',.35,1060,.22,-.4],['w',.5,760,.15,.5],['c',.03,.7,.22]],
 shutter:[1.35,1.6,['t',0,.001,.09,110,44,1,1,.04],['n',0,.001,.06,4800,600,1],['c',0,1.1,.4],['c',.06,.8,.34,-.5],['c',.13,.95,.3,.5],['c',.22,.7,.24,-.3],['c',.33,.85,.2,.4],['c',.48,.6,.13,-.5],['c',.66,.7,.09,.3]],
 chime:[.95,1.1,['t',0,.003,.1,659.3,659.3,.38,.6],['t',.07,.003,.12,987.8,987.8,.36,.6],['t',.14,.003,.24,1318.5,1318.5,.36,.5],['t',.14,.003,.2,2637,2637,.09],['n',.1,.06,.16,3000,7000,.16,2]],
 ping:[.22,1.1,['t',0,.001,.026,1480,1480,.6,.8],['t',.075,.001,.034,1480,1480,.65,.8]],
 tap:[.13,1.2,['c',0,.14,.5],['t',0,.001,.016,950,1250,.5]],
 // Fights
 tick:[.24,1.4,['n',0,.0004,.008,9000,3000,.9],['t',0,.001,.028,1250,680,.6,.6,.02],['c',0,.3,.42]],
 thwack:[.55,1.7,['t',0,.001,.06,175,58,1.2,1,.03],['n',0,.001,.03,2400,500,1.1],['c',.003,.9,.34]],
 fall:[1.15,1.3,['t',0,.002,.1,130,44,1,1,.04],['t',0,.004,.12,293.7,293.7,.32,3],['t',0,.004,.12,440,440,.26,2],['t',.13,.004,.3,392,392,.34,3],['t',.13,.004,.3,587.3,587.3,.26,2]],
 fanfare:[1.35,1.2,['t',0,.003,.09,440,440,.36,2],['t',.08,.003,.09,554.4,554.4,.36,2],['t',.16,.003,.09,659.3,659.3,.36,2],['t',.24,.003,.34,880,880,.4,1.5],['t',.24,.003,.34,1108.7,1108.7,.2,1],['t',.24,.002,.1,140,55,.7,1,.04]],
 clear:[1.7,1.2,['t',0,.004,.12,392,392,.34,1.5],['t',.11,.004,.12,493.9,493.9,.34,1.5],['t',.22,.004,.12,587.3,587.3,.34,1.5],['t',.33,.004,.45,784,784,.38,1.2],['t',.33,.004,.45,987.8,987.8,.22,1],['t',.33,.004,.45,392,392,.2,1.5]],
 horn:[1.5,1.4,['t',0,.05,.4,146.8,146.8,.5,4],['t',0,.05,.4,220,220,.36,4],['t',0,.05,.4,73.4,73.4,.5,3],['t',0,.002,.12,90,40,1,1,.05],['n',0,.03,.25,900,300,.3]],
 sizzle:[.45,1.2,['k',0,.004,.12,190,3800,1],['n',0,.01,.11,3200,1200,.4,.8]],
 gush:[1.25,1.4,['n',0,.03,.32,300,1000,1.3,0,.2,11],['n',0,.02,.2,2600,700,.5,.7],['t',0,.01,.26,74,44,.9,1.5],['k',.05,.05,.3,60,1700,.6]],
 thunder:[2.6,1.8,['n',0,.0004,.014,12000,7000,1.3],['k',0,.001,.07,260,6000,1],['n',0,.001,.1,9000,500,1.4],['t',0,.002,.3,120,34,.9,1,.08],['n',.03,.03,.62,420,110,2.4,0,.4,5]],
 grind:[.36,1.3,['n',0,.01,.09,3200,2100,1.1,5,.1,47],['c',0,.35,.2],['c',.06,.3,.14,.4]],
 shear:[.95,1.5,['n',0,.01,.2,2900,700,1.4,4,.18,39],['t',0,.001,.06,140,55,.9,1,.03],['c',.01,1,.3,-.3],['c',.14,.8,.22,.4],['c',.3,1.2,.16]],
 // The roadside sign. The flap lets go at once and lands .37 s later, when the
 // number does on screen. The buzz is mains hum, so it always has the same pitch.
 flap:[.62,1.3,['n',0,.0004,.005,8000,3000,.3],['w',0,1500,.16],['n',.05,.12,.05,900,2200,.12,1],['n',.366,.0004,.009,9000,2600,1],['w',.366,1150,.9,-.15],['w',.369,1720,.5,.2],['t',.366,.001,.022,420,250,.5],['c',.367,.16,.14],['n',.45,.0004,.005,8000,3000,.25],['w',.45,1350,.24,.1]],
 buzz:[.62,1.3,['n',0,.0004,.005,9000,3000,.7],['c',0,.12,.22],['t',.012,.014,.13,120,120,.5,6],['t',.012,.014,.11,240,240,.26,5],['k',.012,.008,.09,150,5200,.35],['n',.012,.014,.11,5400,4600,.16,3,.1,120]],
 letter:[.13,1.2,['n',0,.0004,.004,7000,3500,.5],['w',0,1900,.5],['t',0,.001,.01,1300,1000,.3]],
 switch:[.34,1.4,['n',0,.0005,.011,6000,1300,.8],['t',0,.001,.034,210,85,1,1,.015],['c',0,.3,.26],['n',.058,.0004,.007,6000,2200,.5],['c',.058,.2,.26,.2],['t',.058,.001,.018,340,180,.5]],
 whistle:[1.25,1.1,['t',0,.14,.38,1250,560,.4,0,.5,6],['n',0,.16,.34,2600,900,.7,1.4,.4]],
 blowoff:[.5,1.3,['n',0,.008,.18,4800,1100,1,2.2,.24],['n',.02,.01,.14,1900,520,.55]],
 whoosh:[.62,1.25,['n',0,.14,.18,160,1200,.85,1.1,.28],['n',.1,.05,.24,1100,210,.9,1,.22]],
 lowwarn:[.42,1.1,['t',0,.01,.11,220,165,.7,1.2,.1],['t',.16,.01,.11,196,155,.55,1.2,.1]],
 medal:[1.25,1.15,['t',0,.004,.1,523.3,523.3,.38,.6],['t',.08,.004,.12,659.3,659.3,.38,.6],['t',.16,.004,.12,784,784,.4,.6],['t',.24,.004,.38,1046.5,1046.5,.46,.5],['t',.24,.004,.32,1568,1568,.18]],
 sgo:[.7,1.2,['t',0,.003,.09,440,440,.42,.8],['t',.07,.003,.1,659.3,659.3,.44,.8],['t',.15,.003,.24,880,880,.5,.7]],
 shatter:[.95,1.5,['n',0,.0004,.012,12000,6800,1.2],['k',0,.002,.2,180,5600,.95],['c',0,.26,.38],['c',.03,.19,.3,-.5],['c',.07,.24,.26,.5],['t',0,.002,.1,160,46,1.1,1,.04]],
 tidal:[1.35,1.4,['n',0,.04,.46,240,1150,1.3,0,.32,8],['n',.02,.03,.38,3200,520,.7,.8],['t',0,.01,.36,88,36,1.2,1.6,.12],['k',.06,.06,.35,70,1800,.55]],
 hornAir:[.75,1.4,['t',0,.015,.22,349.2,349.2,.5,3.2],['t',0,.015,.22,440,440,.4,3.2],['n',0,.01,.2,1800,900,.24,1.2]],
 hornKlaxon:[.68,1.35,['t',0,.008,.12,587,440,.5,4],['t',.14,.008,.16,587,415,.5,4],['n',0,.006,.14,2200,1400,.22,1.5]],
 hornMuscle:[.78,1.4,['t',0,.01,.28,277.2,277.2,.48,2.8],['t',0,.01,.28,349.2,349.2,.42,2.8],['t',0,.01,.28,138.6,138.6,.3,.8]],
 hornOrgan:[.95,1.25,['t',0,.03,.42,220,220,.38,1.5],['t',0,.03,.42,261.6,261.6,.34,1.5],['t',0,.03,.42,311.1,311.1,.3,1.5],['t',0,.03,.42,110,110,.32,1.2]],
 hornSurf:[.65,1.15,['t',0,.006,.12,523.3,523.3,.4,.8],['t',.08,.006,.12,659.3,659.3,.4,.8],['t',.16,.006,.24,784,784,.44,.8]],
 // Wildlife one-shots. Kept airy and short so they sit cleanly behind the engine.
 wings:[.82,1.15,['n',0,.01,.05,920,340,.52,1.1,.06,24],['n',.06,.01,.055,840,310,.62,1.1,.065,22],['n',.13,.01,.06,760,290,.66,1,.07,20],['n',.21,.012,.065,700,270,.56,1,.08,18],['n',.31,.015,.075,640,250,.44,.9,.09,16],['n',.43,.02,.09,560,240,.30,.8,.11,14]],
 gull:[.78,1.1,['t',0,.025,.14,1180,1520,.38,.7,.18],['t',.14,.02,.18,1520,920,.34,.8,.22],['n',.02,.02,.2,1900,1150,.18,1.8,.22],['t',.38,.025,.16,1320,980,.28,.6,.18]],
 crow:[.62,1.25,['t',0,.015,.11,540,420,.42,2.1,.14,38],['n',0,.012,.11,1350,760,.40,2.2,.14,42],['t',.24,.015,.12,510,390,.38,2.1,.15,36],['n',.24,.012,.12,1280,720,.36,2.2,.15,40]],
 bird:[.42,1.1,['t',0,.008,.045,2200,2900,.42,.3,.05],['t',.11,.008,.055,2520,1950,.38,.3,.06],['n',.005,.006,.03,4200,2800,.14,2]],
 hawk:[.95,1.08,['t',0,.04,.34,2350,1580,.42,.5,.42],['n',.02,.05,.32,2900,1750,.18,2.4,.38],['t',.42,.04,.22,2050,1480,.22,.4,.26]]
};
function paint(kind,seed){
 const base=kind.replace(/\d$/,''),recipe=recipes[base],length=recipe?recipe[0]:{boom:2.5,wreck:3.3,crunch:.8,blaze:4.4,windBed:4.4,rainBed:4.4,surfBed:4.4,nightBed:4.4,humBed:4.4,siren:2.9,quake:3.4,hum:2.7,pins:1.5}[base],n=Math.round(length*RATE);
 const L=new Float32Array(n),R=new Float32Array(n),TAU=2*Math.PI;
 let q=(seed*2654435761)>>>0;
 const rnd=()=>{q=(Math.imul(1664525,q)+1013904223)>>>0;return q/4294967296;},hiss=()=>rnd()*2-1;
 const low=hz=>1-Math.exp(-TAU*hz/RATE);
 // Struck metal: a handful of unrelated tones, each dying at its own speed.
 function clang(at,size,level,side=0){
  // Each tone carries on from its last two samples, which is far quicker than
  // working out a sine and a fade for every one.
  const start=Math.round(at*RATE),tones=Array.from({length:7},()=>{
   const w=TAU*(260+rnd()*2300)/size/RATE,r=Math.exp(-1/((.02+rnd()*.13*size)*RATE)),a=.4+rnd()*.6,ph=rnd()*TAU;
   return [2*r*Math.cos(w),r*r,a*Math.sin(ph-w)/r,a*Math.sin(ph-2*w)/(r*r)];
  });
  const end=Math.min(n,start+Math.round(.7*size*RATE)),l=level*(1-.45*side),rr=level*(1+.45*side);
  let smooth=0,knock=1;const k=low(3800/size),dull=Math.exp(-1/(.022*size*RATE));
  for(let i=start;i<end;i++){
   let v=0;
   for(const q of tones){const y=q[0]*q[2]-q[1]*q[3];q[3]=q[2];q[2]=y;v+=y;}
   smooth+=(hiss()-smooth)*k;v=(v*.2+smooth*1.5*knock)*Math.min(1,(i-start)/RATE*1800);knock*=dull;
   L[i]+=v*l;R[i]+=v*rr;
  }
 }
 // One layer of a recipe. Each ear hears its own noise, or a tone a hair apart.
 function layer([type,at,...q]){
  if(type==='c')return clang(at,q[0],q[1],q[2]||0);
  const start=Math.round(at*RATE);
  if(type==='w'){
   const [hz,level,side=0]=q,bend=.95+rnd()*.1;
   for(let i=start;i<Math.min(n,start+.16*RATE);i++){
    const t=(i-start)/RATE,v=level*(Math.sin(TAU*hz*bend*t)+.6*Math.sin(TAU*hz*bend*2.71*t)+.5*hiss()*Math.exp(-t/.004))*Math.exp(-t/.024);
    L[i]+=v*(1-.6*side);R[i]+=v*(1+.6*side);
   }
   return;
  }
  const crackle=type==='k',[rise,fade]=q,end=Math.min(n,start+Math.ceil((rise+fade*7)*RATE)),drop=Math.exp(-1/(fade*RATE)),up=1/(rise*RATE);
  if(crackle){
   const [,,pops,hz,level]=q,k=low(hz);
   for(const out of [L,R]){
    let env=1,pop=0,a=0,b=0;
    for(let i=start,j=0;i<end;i++,j++){
     if(j*up>1)env*=drop;
     if(rnd()<pops/RATE)pop=.4+rnd()*.9;
     pop*=.985;a+=(hiss()*pop-a)*k;b+=(a-b)*.08;
     out[i]+=(a-b)*level*1.9*env*Math.min(1,j*up);
    }
   }
   return;
  }
  const [,,from,to,level,extra=0,glide=fade,flutter=0]=q,slow=Math.exp(-32/(glide*RATE));
  [L,R].forEach((out,side)=>{
   let env=1,hz=from-to,ph=side*.35,a=0,b=0,g=0,h=0,shake=1;
   const damp=type==='n'?1/(extra||.7):0,gain=type==='n'?level*(extra?1+extra*.45:1.5):level;
   for(let i=start,j=0;i<end;i++,j++){
    if(j%32===0){
     const f=to+hz;hz*=slow;
     if(type==='n'){g=Math.tan(Math.PI*Math.min(.46,f/RATE));h=1/(1+g*(g+damp));}else g=TAU*f*(side?1.0018:.9982)/RATE;
     if(flutter)shake=.62+.38*Math.sin(TAU*flutter*j/RATE+side*.9);
    }
    if(j*up>1)env*=drop;
    let v;
    if(type==='n'){
     // A filter that can sweep: soft for a rush of air, ringing for a whine.
     const v0=hiss()-b,v1=h*a+g*h*v0,v2=b+g*v1;a=2*v1-a;b=2*v2-b;v=extra?v1*damp:v2;
    }else{ph+=g;v=Math.sin(ph);if(extra)v=Math.tanh(v*(1+extra))/Math.tanh(1+extra);}
    out[i]+=v*gain*env*shake*Math.min(1,j*up);
   }
  });
 }
 if(recipe){
  recipe.slice(2).forEach(layer);
  let peak=0;
  for(const x of [L,R])for(let i=0;i<n;i++){x[i]=Math.tanh(x[i]*recipe[1]*.7);peak=Math.max(peak,Math.abs(x[i]));}
  const lift=.9/peak,join=Math.round(.05*RATE);
  for(const x of [L,R]){for(let i=0;i<n;i++)x[i]*=lift;for(let i=0;i<join;i++)x[n-1-i]*=i/join;}
  return [L,R];
 }
 function burst(power,tail){
  for(const [out,shift] of [[L,0],[R,1]]){
   q=((seed+shift*77)*2654435761)>>>0;
   let a=0,b=0,c=0,d=0,e=0,f=0,sway=0,ph=0;const kr=low(210),ks=low(5);
   for(let i=0;i<n;i++){
    const t=i/RATE,w=hiss();
    // Crack, then a body whose brightness collapses as the fireball cools.
    f+=(w-f)*.35;
    const kb=low(170+3600*Math.exp(-t/.11)+520*Math.exp(-t/.5));
    a+=(w-a)*kb;b+=(a-b)*kb;
    c+=(w-c)*kr;d+=(c-d)*kr;e+=(w-e)*ks;sway=e*22;
    ph+=TAU*(38+92*Math.exp(-t/.085))/RATE;
    const v=(w-f)*.62*Math.exp(-t/.011)
     +b*3.1*Math.min(1,t*420)*(.80*Math.exp(-t/.17)+.20*Math.exp(-t/.62))
     +Math.sin(ph)*.95*Math.min(1,t*260)*Math.exp(-t/.31)
     +d*3.4*tail*(1-Math.exp(-t/.10))*Math.exp(-t/.72)*(1+.6*Math.max(-1,Math.min(1,sway)));
    out[i]+=Math.tanh(v*1.75*power)*.86;
   }
  }
 }
 if(base==='boom')burst(1,1);
 if(base==='wreck'){
  burst(1.05,.85);
  clang(.012,1.5,.42);clang(.05,1.1,.30,-.6);clang(.11,.8,.26,.6);
  // Glass, then the pieces come down: fewer and quieter each time.
  for(let i=0;i<16;i++)clang(.07+rnd()*.6,.2+rnd()*.1,.075*(1-i/24),hiss());
  for(let i=0,t=.5;i<9;i++,t+=.09+rnd()*.26)clang(t,.55+rnd()*.7,.30*Math.pow(.84,i),hiss());
 }
 if(base==='crunch'){
  let ph=0;
  for(let i=0;i<n;i++){const t=i/RATE;ph+=TAU*(52+95*Math.exp(-t/.03))/RATE;const v=Math.sin(ph)*.8*Math.min(1,t*400)*Math.exp(-t/.085);L[i]+=v;R[i]+=v;}
  for(let i=0,t=0;i<7;i++,t+=.008+rnd()*.032)clang(t,.55+rnd()*.95,.5*Math.pow(.86,i),hiss()*.6);
  for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]*1.5)*.85;R[i]=Math.tanh(R[i]*1.5)*.85;}
 }
 if(base==='blaze'){
  for(const out of [L,R]){
   let a=0,b=0,sway=0,pop=0,snap=0,k=.3;const kr=low(330),ks=low(3);
   for(let i=0;i<n;i++){
    const w=hiss();a+=(w-a)*kr;b+=(a-b)*kr;sway+=(w-sway)*ks;
    if(rnd()<11/RATE){pop=.25+rnd()*rnd()*1.1;k=.12+rnd()*.5;}
    pop*=.9935;snap+=(w*pop-snap)*k;
    out[i]=b*1.7*(1+Math.max(-.7,Math.min(.9,sway*26)))+snap*.75;
   }
  }
 }
 // Ambient world loops: wind, rain, ocean surf, night insects and industrial hum.
 if(base==='windBed'){
  for(const [out,side] of [[L,0],[R,1]]){
   let a=0,b=0,sway=0;const k1=low(460),k2=low(1.6);
   for(let i=0;i<n;i++){
    const t=i/RATE,w=hiss();a+=(w-a)*k1;b+=(a-b)*k1;sway+=(w-sway)*k2;
    const swell=.62+.38*Math.sin(TAU*t/4.0+side*.9)+Math.max(-.35,.45*sway*24);
    out[i]=Math.tanh(b*2.6*Math.max(.18,swell))*.72;
   }
  }
 }
 if(base==='rainBed'){
  for(const out of [L,R]){
   let hi=0,lo=0,pop=0,drop=0;const kh=low(4200),kl=low(500),kd=low(5200);
   for(let i=0;i<n;i++){
    const w=hiss();hi+=(w-hi)*kh;lo+=(hi-lo)*kl;
    if(rnd()<120/RATE)pop=.3+rnd()*.7;
    pop*=.986;drop+=(w*pop-drop)*kd;
    out[i]=Math.tanh((hi-lo)*1.15+drop*.55)*.62;
   }
  }
 }
 if(base==='surfBed'){
  for(const [out,side] of [[L,0],[R,1]]){
   let a=0,b=0,foam=0;const kw=low(340),kf=low(2400);
   for(let i=0;i<n;i++){
    const t=i/RATE,w=hiss(),wave=Math.pow(.5+.5*Math.sin(TAU*t/4.0+side*.25),1.7);
    a+=(w-a)*kw;b+=(a-b)*kw;foam+=(w-foam)*kf;
    const wash=b*2.8*(.25+.75*wave)+(foam-a)*.38*Math.pow(wave,1.8);
    out[i]=Math.tanh(wash)*.75;
   }
  }
 }
 if(base==='nightBed'){
  for(const [out,side] of [[L,0],[R,1]]){
   const f1=side?4340:4180,f2=side?4680:4520,r1=side?3.8:3.5,r2=side?4.4:4.2;
   for(let i=0;i<n;i++){
    const t=i/RATE;
    const g1=Math.pow(Math.max(0,Math.sin(TAU*r1*t+side*1.1)),4)*(.55+.45*Math.sin(TAU*26*t));
    const g2=Math.pow(Math.max(0,Math.sin(TAU*r2*t+2.1-side*.8)),4)*(.55+.45*Math.sin(TAU*31*t));
    const c1=Math.sin(TAU*f1*t)*g1*.58,c2=Math.sin(TAU*f2*t)*g2*.42;
    out[i]=Math.tanh((c1+c2)*(.75+.25*Math.sin(TAU*.5*t+side)))*.68;
   }
  }
 }
 if(base==='humBed'){
  for(const [out,side] of [[L,0],[R,1]]){
   let a=0,b=0;const kr=low(140);
   for(let i=0;i<n;i++){
    const t=i/RATE,w=hiss();a+=(w-a)*kr;b+=(a-b)*kr;
    const tone=Math.sin(TAU*60*t+side*.08)*.32+Math.sin(TAU*120*t+side*.14)*.14;
    out[i]=Math.tanh((tone+b*1.6)*(.88+.12*Math.sin(TAU*.75*t+side)))*.62;
   }
  }
 }
 // Two horns a fifth apart wind up and down, with an echo off the buildings.
 if(base==='siren'){
  let p1=0,p2=0;const echo=Math.round(.19*RATE);
  for(let i=0;i<n;i++){
   const t=i/RATE,hz=235+175*Math.sin(Math.min(1,t/1.15)*Math.PI*.5)*(t<1.7?1:Math.exp(-(t-1.7)*1.5)),k=Math.min(1,t*7)*Math.min(1,Math.max(0,2.6-t)*2);
   p1+=TAU*hz/RATE;p2+=TAU*hz*1.498/RATE;
   const v=(Math.tanh(2.2*Math.sin(p1))+.6*Math.tanh(2*Math.sin(p2)))*.2*k;
   L[i]+=v+(i>echo?R[i-echo]*.3:0);R[i]+=v*.92+(i>echo*1.4?L[Math.round(i-echo*1.4)]*.3:0);
  }
 }
 // Ground rumble: two layers of slow noise that swell and die away.
 if(base==='quake')for(const out of [L,R]){
  let a=0,b=0,c=0,sway=0;const k1=low(95),k2=low(420),ks=low(6);
  for(let i=0;i<n;i++){
   const t=i/RATE,w=hiss();a+=(w-a)*k1;b+=(a-b)*k1;c+=(w-c)*k2;sway+=(w-sway)*ks;
   out[i]=Math.tanh((b*15+c*.55*(1+Math.max(-1,Math.min(1,sway*30))))*Math.min(1,t*3)*Math.pow(Math.sin(Math.PI*Math.min(1,t/3.4)),.6))*.72;
  }
 }
 // A wavering chord for the saucer.
 if(base==='hum')for(const [out,side] of [[L,-1],[R,1]]){
  const ph=[0,0,0];
  for(let i=0;i<n;i++){
   const t=i/RATE,k=Math.pow(Math.sin(Math.PI*Math.min(1,t/2.7)),.7);let v=0;
   [[112,.5],[224.8,.26],[449,.17]].forEach(([hz,a],j)=>{ph[j]+=TAU*hz*(1+.035*Math.sin(TAU*(5.2+j*.7)*t+side*.6))/RATE;v+=a*Math.sin(ph[j]);});
   out[i]=v*k*.62*(.72+.28*Math.sin(TAU*9*t+side));
  }
 }
 // A heavy knock, then wood scattering in every direction.
 if(base==='pins'){
  let ph=0;
  for(let i=0;i<n;i++){const t=i/RATE;ph+=TAU*(60+120*Math.exp(-t/.025))/RATE;const v=Math.sin(ph)*.9*Math.min(1,t*500)*Math.exp(-t/.11);L[i]+=v;R[i]+=v;}
  for(let k=0;k<15;k++){
   const at=Math.round((.01+rnd()*rnd()*.75)*RATE),hz=620+rnd()*900,side=hiss(),a=.5*(1-k/22);
   for(let i=at;i<Math.min(n,at+.14*RATE);i++){const t=(i-at)/RATE,v=a*(Math.sin(TAU*hz*t)+.6*Math.sin(TAU*hz*2.71*t)+.5*hiss()*Math.exp(-t/.004))*Math.exp(-t/.022);L[i]+=v*(1-.6*side);R[i]+=v*(1+.6*side);}
  }
  for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]*1.2)*.88;R[i]=Math.tanh(R[i]*1.2)*.88;}
 }
 // Loops join up; everything else ends in silence.
 const isLoop=base==='blaze'||base.endsWith('Bed');
 const join=Math.round((isLoop?.4:.12)*RATE);
 if(isLoop){
  const keep=n-join,out=[L,R].map(x=>{for(let i=0;i<join;i++){const u=i/join;x[i]=x[i]*Math.sqrt(u)+x[keep+i]*Math.sqrt(1-u);}return x.subarray(0,keep);});
  return out;
 }
 if(base==='wreck')for(const x of [L,R])for(let i=0;i<n;i++)x[i]=Math.tanh(x[i]*1.15)*.95;
 for(let i=0;i<join;i++){const u=i/join;L[n-1-i]*=u;R[n-1-i]*=u;}
 return [L,R];
}
// Procedural seamless music loops for arenas that previously shared bgm.mp3.
// Rendered lazily only when Music is enabled and the arena is active.
const synthTracks=new Set(['fossil','drivein','ironworks','pier']);
const FX_LEVEL=.52,MUSIC_LEVEL=.28*.52,MUSIC_DUCK=.10*.52;
function paintTrack(kind){
 const bpm=kind==='pier'?114:kind==='ironworks'?126:kind==='drivein'?118:112;
 const beat=60/bpm,bars=4,len=beat*4*bars,n=Math.round(len*RATE),TAU=2*Math.PI;
 const L=new Float32Array(n),R=new Float32Array(n);
 let seed=kind==='ironworks'?9013:kind==='drivein'?8731:9619;
 const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const add=(at,dur,fn)=>{
  const s=Math.round(at*RATE),e=Math.min(n,s+Math.round(dur*RATE));
  for(let i=s;i<e;i++){const t=(i-s)/RATE;const v=fn(t);L[i]+=v[0];R[i]+=v[1];}
 };
 const kick=(at,freq=120,decay=.16,amt=.5)=>add(at,decay*4,t=>{
  const f=freq*Math.exp(-t*18)+38,v=Math.sin(TAU*f*t)*Math.exp(-t/decay)*amt;return [v,v];
 });
 const hat=(at,amt=.12,decay=.035)=>add(at,decay*5,t=>{
  const v=(rnd()*2-1)*Math.exp(-t/decay)*amt;return [v*.9,v*1.1];
 });
 const note=(at,dur,hz,wave,amt,pan=0)=>add(at,dur,t=>{
  const env=Math.min(1,t/.008)*Math.exp(-t/(dur*.45))*amt;
  const p=Math.sin(TAU*hz*t),s=wave==='saw'?Math.tanh(p*2.6)*.65:wave==='sq'?Math.sign(p)*.45:p;
  const v=s*env;return [v*(1-.4*pan),v*(1+.4*pan)];
 });
 if(kind==='pier'){
  // Calliope over a half-time bass line, with the echo trading sides.
  const roots=[55,65.41,49,41.2],tune=[440,659.25,523.25,493.88,392,523.25,659.25,783.99,587.33,493.88,392,440,329.63,415.3,493.88,659.25];
  for(let b=0;b<bars*4;b++){
   const t=b*beat,r=roots[b>>2],pan=b%2?.55:-.55;
   if(b%2===0)kick(t,105,.18,.46);
   hat(t+beat*.5,.075,.06);
   note(t,beat*.96,r,'saw',.32);
   note(t,beat*.72,tune[b],'sine',.21,pan);
   note(t+beat*.375,beat*.54,tune[b]*2,'sine',.068,-pan);
   if(b%4===0)note(t,beat*3.9,r*6,'sine',.11,-pan);
  }
 }else if(kind==='fossil'){
  const bass=[73.42,73.42,82.41,65.41],mel=[293.66,329.63,392,440,523.25,392,329.63,293.66];
  for(let b=0;b<bars*4;b++){
   const t=b*beat,hz=bass[Math.floor(b/4)%4];
   if(b%2===0)kick(t,98,.2,.46);
   if(b%4===2)kick(t+beat*.5,135,.13,.3);
   hat(t+beat*.5,.08,.04);
   note(t,beat*.92,hz,'tri',.34,0);
   note(t+beat*.5,beat*.75,mel[b%mel.length],'sine',.17,b%2?-.5:.5);
   if(b%4===0)note(t,beat*3.8,hz*3,'sine',.10,b%8?-.3:.3);
  }
 }else if(kind==='drivein'){
  const roots=[65.41,55,73.42,49],arp=[261.63,311.13,392,466.16];
  for(let b=0;b<bars*4;b++){
   const t=b*beat,r=roots[Math.floor(b/4)%4];
   kick(t,128,.14,.44);
   if(b%2===1)add(t,.22,u=>{const v=(rnd()*2-1)*Math.exp(-u/.06)*.22;return [v,v];});
   for(let j=0;j<2;j++)hat(t+j*beat*.5+beat*.25,.07,.03);
   for(let j=0;j<4;j++)note(t+j*beat*.25,beat*.28,arp[(b+j)%4]*(Math.floor(b/4)%2?1:.89),'saw',.12,j%2?-.45:.45);
   if(b%4===0){note(t,beat*3.9,r,'saw',.28,0);note(t,beat*3.9,r*4,'sine',.09,-.25);note(t,beat*3.9,r*6,'sine',.08,.25);}
  }
 }else{
  const riff=[55,55,61.74,55,65.41,55,49,55];
  for(let b=0;b<bars*4;b++){
   const t=b*beat,r=riff[b%riff.length];
   kick(t,140,.13,.52);
   if(b%2===1)add(t,.18,u=>{const v=(Math.sin(TAU*680*u)+.6*Math.sin(TAU*1420*u))*Math.exp(-u/.04)*.16;return [v*.8,v*1.1];});
   hat(t+beat*.5,.11,.025);
   note(t,beat*.45,r,'saw',.36,0);
   note(t+beat*.5,beat*.4,r*2,'sq',.18,b%2?.4:-.4);
   if(b%4===0){note(t,beat*.8,r*2,'saw',.22,-.3);note(t,beat*.8,r*3,'saw',.16,.3);}
  }
 }
 // Soft-limit and fade wrap seam cleanly.
 const fade=Math.round(.06*RATE);
 for(const x of [L,R]){
  for(let i=0;i<n;i++)x[i]=Math.tanh(x[i]*.92)*.82;
  for(let i=0;i<fade;i++){const u=i/fade;x[i]*=u;x[n-1-i]*=u;}
 }
 return [L,R];
}
function create(Context){
 let bed,flame,flameSide,lastFlame=-1,whine,whineSide,whineLoop,lastWhine=-1,busy=[],light=[],boosted=false,painted=Object.create(null),synthBufs=Object.create(null),synthNode=null;
 let ambLp,ambWindFilter,ambWindGain,ambRainGain,ambSurfGain,ambSurfPan,ambNightGain,ambHumGain,lastAmb=-1;
 let ac,mix,bgmGain,vox,gain,motor,tread,filter,noise,on=false,ticket=0,last=Object.create(null),lastEngine=-1;
 // Where the sliders in Settings stand. Full is the mix the game was balanced at.
 const mixer={music:1,effects:1,voices:1};
 let spaceIn,spaceDelay,spaceFb,spaceLp,spaceWet,roofSend,coverMix=0,arenaSpace='mall';
 const SPACE={
  mall:[.095,.28,2100,.22],ironworks:[.135,.34,3200,.24],fossil:[.21,.26,1800,.18],
  suburbs:[.11,.16,1700,.11],drivein:[.16,.12,1500,.08],pier:[.18,.20,2400,.14],airport:[.23,.18,2300,.12]
 };
 function tuneSpace(){
  if(!spaceDelay||!ac)return;
  const [dt,fb,hz,wet]=SPACE[arenaSpace]||SPACE.mall,t=ac.currentTime;
  spaceDelay.delayTime.setTargetAtTime(dt,t,.1);
  spaceFb.gain.setTargetAtTime(fb,t,.1);
  spaceLp.frequency.setTargetAtTime(hz,t,.1);
  spaceWet.gain.setTargetAtTime(wet+.12*coverMix,t,.1);
 }
 // Only the car feeds the extra reflection under cover. The changing
 // delay of a moving listener would bend the pitch, so ease the level.
 function setCover(value){
  if(!roofSend||coverMix===value)return;
  coverMix=value;
  roofSend.gain.setTargetAtTime(.44*value,ac.currentTime,.065);
  tuneSpace();
 }
 let buffers=Object.create(null),requested=new Map(),samplesRequested=false,lastVoice=-10,queuedVoice=null,voiceTimer=null;
 let bgm=null,mediaKey=null,mediaPlaying=false,mediaTicket=0,musicOn=false,bgmTrack='bgm',home='bgm',battle=null,bossOn=false,hiddenNow=false,musicContextFailed=false;
 let tuning='classic',skip=null,sprinting=false,unavailable=null,previewing=false;
 // Driver dialogue is decoded only on demand. A buffer already playing
 // remains owned by its source, so dropping an older take is safe.
 const takes=new Map(),nightSamples=new Set();
 let exhaust=null,engineType=-1,exhaustLevel=null,fetchMotor=-1,retryMotor=0,recordOut=null;
 function rememberSample(key,decoded){
  buffers[key]=decoded;
  if(key.startsWith('night-')){
   nightSamples.add(key);
   while(nightSamples.size>14){
    const oldest=nightSamples.values().next().value;
    nightSamples.delete(oldest);delete buffers[oldest];
   }
  }
  if(!key.startsWith('vo-')||coreSamples.includes(key))return;
  takes.set(key,true);
  while(takes.size>12){
   const oldest=takes.keys().next().value;
   takes.delete(oldest);delete buffers[oldest];
  }
 }
 function preview(active){
  if(active===previewing)return;
  previewing=active;
  if(active)cancelDialogue();
  syncMusic();
 }
 function signalFx(name,level=.58){
  if(!on||ac?.state!=='running'||hiddenNow)return;
  const key='signal-fx-'+name,at=ac.currentTime;
  if(buffers[key])playBuffer(key,mix,level);
  else ensureSample(key)?.then(()=>{
   if(on&&!hiddenNow&&ac.currentTime-at<.36)playBuffer(key,mix,level);
  });
 }
 // The recording tap sees only our two game buses. No microphone or tab audio.
 function recordBus(){
  if((!on&&!musicOn)||hiddenNow)return;
  try{
   if(!ac&&musicOn){openContext();resumeContext().then(()=>wireBgm(bgm)).catch(()=>{});}
   if(!ac?.createMediaStreamDestination)return;
   const out=ac.createMediaStreamDestination(),sources=recordOut?[recordOut]:[mix,bgmGain,vox];
   for(const n of sources)n.connect(out);
   return {stream:out.stream,close(){
    for(const n of sources)try{n.disconnect(out);}catch(_){}
    for(const track of out.stream.getTracks())track.stop();
   }};
  }catch(_){return;}
 }
 function warmNight(names){
  if(!on||hiddenNow||!ac)return;
  for(const name of names)ensureSample(name.startsWith('vo-')?'vo-night-'+name.slice(3):'night-'+name);
 }
 function nightFx(name,level=.65,pan=0){
  if(!on||hiddenNow||ac?.state!=='running')return;
  const key='night-fx-'+name,t=ac.currentTime,id=ticket;
  if(last[key]&&t-last[key][0]<.13)return;
  last[key]=[t];
  const play=()=>{
   if(!on||hiddenNow||ticket!==id||ac.currentTime-t>.44)return;
   if(!buffers[key])return effect(name,pan,level);
   let out=spaceIn||mix;
   if(pan&&ac.createStereoPanner){
    out=ac.createStereoPanner();out.pan.value=Math.min(1,Math.max(-1,pan));out.connect(spaceIn||mix);
   }
   playBuffer(key,out,level);
  };
  if(buffers[key])play();
  else {
   const job=ensureSample(key);
   if(job)job.then(play);else play();
  }
 }
 function setStation(key,temporary=false){
  skip=temporary&&station.some(t=>t.key===key)?key:null;
  if(!skip)tuning=key==='classic'||station.some(t=>t.key===key)?key:'auto';
  unavailable=null;track();
 }
 let wiredPlayer=null;
 function ensureSample(key){
  if(buffers[key])return;
  if(requested.has(key))return requested.get(key);
  if(!ac||typeof fetch!=='function'||typeof ac.decodeAudioData!=='function')return;
  const job=fetch(trackUrl(key)).then(r=>r.ok?r.arrayBuffer():null).then(buf=>buf&&ac.decodeAudioData(buf)).then(decoded=>{if(decoded)rememberSample(key,decoded);}).catch(()=>{}).finally(()=>requested.delete(key));
  requested.set(key,job);
  return job;
 }
 function loadSamples(){
  if(samplesRequested){loadArenaSamples();return;}
  if(!ac||typeof fetch!=='function'||typeof ac.decodeAudioData!=='function')return;
  samplesRequested=true;
  for(const key of coreSamples)ensureSample(key);
  for(const [key] of Object.values(cuts))ensureSample(key);
  // Queue the extra one-shots behind the initial game sounds, four at a time.
  const pending=Object.keys(levels);
  async function nextSample(){
   while(on&&pending.length)await ensureSample(fmSample(pending.shift()));
   if(pending.length)samplesRequested=false;
  }
  for(let i=0;i<4;i++)nextSample();
  loadArenaSamples();
 }
 function wireBgm(el){
  if(!el||ac?.state!=='running'||!bgmGain||typeof ac.createMediaElementSource!=='function'||wiredPlayer===el)return;
  try{
   const node=ac.createMediaElementSource(el);
   node.connect(bgmGain);
   wiredPlayer=el;
   el.volume=1;
  }catch(_){el.volume=.28*mixer.music;}
 }
 function composeOrder(){
  const rank=k=>{const i=sheetPriority.indexOf(k);return i<0?sheetPriority.length:i;};
  return sheets.slice().sort((a,b)=>rank(a[0])-rank(b[0]));
 }
 // One sheet at a time, prioritized with combat sounds first and scheduled
 // during idle slices so turning Sound on never holds up a frame.
 function storeSheet(name,data){
  const b=ac.createBuffer(2,data[0].length,RATE);
  data.forEach((x,i)=>b.getChannelData(i).set(x));painted[name]=b;
 }
 // Move the existing effects bank off the driving thread. Each sheet
 // transfers once, in priority order. Restricted pages use idle slices.
 function prepareEffects(){
  const list=composeOrder();
  if(!workerUrl||!root.Worker||!ac.createBuffer||!ac.createBufferSource)return compose(list);
  let worker,done=false;
  const fallback=()=>{
   if(done)return;
   done=true;worker?.terminate();
   compose(list.filter(([name])=>!painted[name]));
  };
  try{
   worker=new root.Worker(workerUrl);
   worker.onerror=e=>{e.preventDefault?.();fallback();};
   worker.onmessageerror=fallback;
   worker.onmessage=({data})=>{
    if(done)return;
    if(!data){done=true;worker.terminate();return;}
    try{storeSheet(data.name,data.channels);}catch(_){fallback();}
   };
   worker.postMessage(list);
  }catch(_){fallback();}
 }
 function compose(list){
  const next=list.shift();
  if(!next||!ac.createBuffer||!ac.createBufferSource)return;
  const run=()=>{
   try{
    storeSheet(next[0],paint(...next));
   }catch(_){return;}
   compose(list);
  };
  if(typeof root.requestIdleCallback==='function')root.requestIdleCallback(run,{timeout:120});
  else if(typeof setTimeout==='function')setTimeout(run,24);
 }
 function playBuffer(key,output,vol=.75){
  const buf=buffers[key];
  if(!buf||!ac||ac.state!=='running')return false;
  try{
   const src=ac.createBufferSource(),g=ac.createGain();
   src.buffer=buf;g.gain.value=vol;
   src.connect(g);g.connect(output);src.start(ac.currentTime);
   if(key.startsWith('vo-'))spoken=src;
   return true;
  }catch(_){return false;}
 }
 function flush(){
  if(!gain)return;
  for(const channel of [gain,tread,flame,whine,exhaustLevel,ambWindGain,ambRainGain,ambSurfGain,ambNightGain,ambHumGain])if(channel){
   channel.gain.cancelScheduledValues(ac.currentTime);
   channel.gain.setTargetAtTime(0,ac.currentTime,.029);
  }
  lastEngine=lastFlame=lastWhine=lastAmb=-1;setCover(0);
  if(exhaust){
   try{exhaust.stop(ac.currentTime+.15);}catch(_){}
   exhaust=exhaustLevel=null;engineType=fetchMotor=-1;
  }
 }
 function buildEngine(){
  // Engine and tires share a channel that dips under a nearby explosion.
  bed=ac.createGain();bed.gain.value=1;bed.connect(mix);
  gain=ac.createGain();gain.gain.value=0;gain.connect(bed);
  if(spaceDelay){
   roofSend=ac.createGain();roofSend.gain.value=0;roofSend.connect(spaceDelay);gain.connect(roofSend);
  }
  motor=ac.createOscillator();motor.type='triangle';motor.frequency.value=35;
  if(ac.createPeriodicWave){
   const harmonics=Float32Array.from([0,.82,.32,.14,.36,.06,.125,.07,.08,.036,.061,.022,.037]);
   motor.setPeriodicWave(ac.createPeriodicWave(new Float32Array(harmonics.length),harmonics));
  }
  motor.connect(gain);motor.start();
  if(!ac.createBuffer||!ac.createBiquadFilter)return;
  noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
  const sample=noise.getChannelData(0);
  let seed=723;
  for(let i=0;i<sample.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   sample[i]=seed/2147483648-1;
  }
  const loop=ac.createBufferSource();loop.buffer=noise;loop.loop=true;
  filter=ac.createBiquadFilter();filter.type='bandpass';filter.Q.value=2.4;
  tread=ac.createGain();tread.gain.value=0;
  loop.connect(filter);filter.connect(tread);tread.connect(bed);if(roofSend)tread.connect(roofSend);loop.start();
 }
 // The effects and music buses have separate gains. Muting the engine must
 // leave a music-only session audible, including tracks routed through Web Audio.
 function openContext(){
  if(ac)return;
  if(!Context)throw new Error('No audio');
  ac=new Context();mix=ac.createGain();mix.gain.value=on?FX_LEVEL*mixer.effects:0;
  bgmGain=ac.createGain();bgmGain.gain.value=MUSIC_LEVEL*mixer.music;
  vox=ac.createGain();vox.gain.value=on?FX_LEVEL*mixer.voices:0;
  let output=ac.destination;
  if(ac.createDynamicsCompressor){
   const limit=ac.createDynamicsCompressor(),out=ac.createGain();
   limit.threshold.value=-9;limit.knee.value=6;limit.ratio.value=12;limit.attack.value=.003;limit.release.value=.18;
   out.gain.value=TRIM;limit.connect(out);out.connect(ac.destination);output=limit;recordOut=out;
  }
  mix.connect(output);bgmGain.connect(output);vox.connect(output);
  if(ac.createDelay&&ac.createBiquadFilter&&ac.createGain){
   try{
    spaceIn=ac.createGain();spaceIn.gain.value=1;
    spaceDelay=ac.createDelay(1);spaceFb=ac.createGain();
    spaceLp=ac.createBiquadFilter();spaceLp.type='lowpass';spaceLp.Q.value=.5;
    spaceWet=ac.createGain();
    // Split individual effects before the dry mix. Sending the master
    // here also echoes warnings and feeds the delay back into itself.
    spaceIn.connect(mix);spaceIn.connect(spaceDelay);spaceDelay.connect(spaceLp);
    spaceLp.connect(spaceFb);spaceFb.connect(spaceDelay);
    spaceLp.connect(spaceWet);spaceWet.connect(mix);
    tuneSpace();
   }catch(_){spaceIn=spaceDelay=spaceFb=spaceLp=spaceWet=null;}
  }
 }
 function suspendContext(){
  if(ac&&ac.state==='running'&&typeof ac.suspend==='function')try{ac.suspend().catch?.(()=>{});}catch(_){}
 }
 function resumeContext(){
  if(!ac)return Promise.resolve();
  let p;
  try{p=ac.resume?.();}catch(e){return Promise.reject(e);}
  return Promise.resolve(p).then(()=>{
   if(hiddenNow){suspendContext();return;}
   musicContextFailed=false;syncMusic();
  });
 }
 // Effects and voices share the Sound switch, each at its own level.
 function openSound(){
  if(!ac)return;
  mix.gain.setTargetAtTime(on?FX_LEVEL*mixer.effects:0,ac.currentTime,.015);
  vox.gain.setTargetAtTime(on?FX_LEVEL*mixer.voices:0,ac.currentTime,.015);
 }
 function setVolume(kind,value){
  if(!(kind in mixer)||!Number.isFinite(value))return;
  mixer[kind]=Math.min(1,Math.max(0,value));
  if(kind!=='music')return openSound();
  if(bgmGain){
   bgmGain.gain.cancelScheduledValues(ac.currentTime);
   bgmGain.gain.setTargetAtTime(MUSIC_LEVEL*mixer.music,ac.currentTime,.015);
  }
  if(bgm&&bgm!==wiredPlayer)bgm.volume=.28*mixer.music;
 }
 async function toggle(){
  const id=++ticket;on=!on;
  if(!on){
   cancelDialogue();flush();
   openSound();
   return false;
  }
  try{
   openContext();
   if(!motor){buildEngine();prepareEffects();}
   openSound();
   await resumeContext();
   loadSamples();
  }catch(_){if(id===ticket){on=false;flush();openSound();musicContextFailed=true;syncMusic();}}
  return on;
 }
 // One recorded loop at a time. The old engine remains audible while
 // the take decodes or if this device has no sample player.
 function engineBed(t,type,v,gear,boost,air,strain=0){
  const key='night-engine'+type;
  if(exhaust&&type!==engineType){
   exhaustLevel.gain.setTargetAtTime(0,t,.025);exhaust.stop(t+.14);
   exhaust=exhaustLevel=null;
  }
  if(type<0)return false;
  if(!exhaust){
   if(!buffers[key]){
    if(fetchMotor!==type||t>=retryMotor){fetchMotor=type;retryMotor=t+7;ensureSample(key);}
    return false;
   }
   exhaust=ac.createBufferSource();exhaust.buffer=buffers[key];exhaust.loop=true;
   // Both ends have 120 ms of the adjacent turn of the same recording.
   exhaust.loopStart=.12;exhaust.loopEnd=Math.max(.14,buffers[key].duration-.12);
   exhaustLevel=ac.createGain();exhaustLevel.gain.value=0;
   exhaust.connect(exhaustLevel);exhaustLevel.connect(bed);if(roofSend)exhaustLevel.connect(roofSend);exhaust.start(t,.12);engineType=type;
  }
  const pitch=[.60,.59,.72,.63,.67,.66,.61,.51,.59,.57,.65][type]||.6;
  const rpm=pitch+v*1.24-gear*.185+(boost?.18:air?.12:0)-strain*.16;
  exhaust.playbackRate.setTargetAtTime(rpm,t,.075);
  const power=(.166+v*.241+(boost?.106:0))*(air?.73:1)*(1+strain*.42);
  exhaustLevel.gain.setTargetAtTime(power,t,.059);
  return true;
 }
 // `grade` is how steeply the road climbs under the car. The engine labors on
 // the way up and runs easy on the way down.
 function engine(speed,running,type=0,boost=false,slide=0,air=false,night=false,grade=0){
  if(!on||!ac)return;
  if(!running){boosted=false;flush();return;}
  if(ac.state!=='running'||ac.currentTime-lastEngine<.032)return;
  const t=ac.currentTime,v=Math.min(1,Math.max(0,speed/380));
  if(boost&&!boosted&&painted.surge)effect('surge');
  boosted=boost;
  const gear=Number(v>.34)+Number(v>.67)+Number(v>.92);
  lastEngine=t;
  const strain=air?0:Math.max(-1,Math.min(1,grade*2.4));
  motor.frequency.setTargetAtTime(([43,31,36,49,34,26,32,54,39,55,28][type]??40)+v*110-gear*13+(boost?21:air?14:0)-strain*11,t,.058);
  const recorded=engineBed(t,night?type:-1,v,gear,boost,air,strain);
  gain.gain.setTargetAtTime((.05+v*.087+(boost?.033:0))*(1+strain*.42)*(recorded?.12:1),t,.049);
  if(tread){
   const slip=air?0:Math.min(1,Math.max(0,(Math.abs(slide)-52)/108));
   filter.frequency.setTargetAtTime(370+slip*1720+v*280,t,.041);
   filter.Q.setTargetAtTime(1.3+slip*4,t,.04);
   tread.gain.setTargetAtTime((air?0:.033*v)+(boost?.099:0)+slip*.32,t,.04);
  }
 }
 // `far` runs from 0 beside the car to 1 at the edge of hearing.
 function effect(name,pan=0,level=1,far=0){
  if(!on||ac?.state!=='running'||!cues[name])return;
  const t=ac.currentTime;
  // A distant bang must not swallow a close one a moment later.
  const channel=level>=1?name:name+'-field',before=last[channel];
  if(before&&t-before[0]<.058&&level<=before[1]*1.5)return;
  last[channel]=[t,level];
  const bus=spaceIn&&!/^(?:sign|countFlip|lowArmor|lock|acquired|gateAhead)/.test(name)?spaceIn:mix;
  let output=bus;
  if(pan&&ac.createStereoPanner){
   output=ac.createStereoPanner();output.pan.value=Math.max(-1,Math.min(1,pan));output.connect(bus);
  }
  if(far>.02&&ac.createBiquadFilter){
   const air=ac.createBiquadFilter();air.type='lowpass';air.Q.value=.4;
   air.frequency.value=260+15000*Math.pow(1-Math.min(1,far),3);air.connect(output);output=air;
  }
  const volume=levels[name]||(name===showSounds[arenaSpace]?.84:0);
  if(volume&&playBuffer(fmSample(name),output,volume*level)){
   // The short FM recordings supply the attack. Keep the local voice
   // underneath them so loading a sample doesn't bury the gun in the mix.
   if(name==='scatterFire'||name==='seekerFire'||name==='mortarFire'||name==='breaker'||name==='remotePlant')
    blow(name,output,level*.84);
   return;
  }
  const cue=cuts[name]||field[name];
  if(cue&&playBuffer(cue[0],output,cue[2]*level))return;
  if(field[name])ensureSample(cue[0]);
  if(blow(name,output,level))return;
  function envelope(source,start,length,volume){
   const g=ac.createGain();
   g.gain.setValueAtTime(volume*level,start);
   g.gain.exponentialRampToValueAtTime(.0001,start+length);
   source.connect(g);g.connect(output);
  }
  const [from,to,time,wave,vol]=cues[name],o=ac.createOscillator();
  o.type=wave;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+time);
  envelope(o,t,time,vol);o.start(t);o.stop(t+time);
  if(sampleMap[name])playBuffer(sampleMap[name],output,.68*level);
  if(noise&&texture[name]){
   const [hz,end,duration,volume]=texture[name],burst=ac.createBufferSource(),band=ac.createBiquadFilter();
   burst.buffer=noise;band.type='lowpass';band.Q.value=.7;
   band.frequency.setValueAtTime(hz,t);band.frequency.exponentialRampToValueAtTime(end,t+duration);
   burst.connect(band);envelope(band,t,duration,volume);burst.start(t);burst.stop(t+duration);
  }
 }
 // Plays a composed sound, slightly different each time. False until ready.
 function blow(name,output,level){
  const voice=voices[name],kind=loud[name]||voice?.[0];
  if(!kind)return false;
  const choice=painted[kind+'2']&&Math.random()<.5?kind+'2':kind,b=painted[choice];
  if(!b)return false;
  const t=ac.currentTime;
  if(voice){
   light=light.filter(q=>q>t);
   if(light.length>8&&level<.6)return true;
   light.push(t+Math.min(.5,b.length/RATE));
   const src=ac.createBufferSource(),g=ac.createGain();
   src.buffer=b;src.playbackRate.value=voice[1]*(tuned.has(kind)?1:.94+Math.random()*.12);
   g.gain.value=voice[2]*level;src.connect(g);g.connect(output);src.start(t);
   if(sampleMap[name])playBuffer(sampleMap[name],output,.3*level);
   return true;
  }
  busy=busy.filter(q=>q>t);
  if(busy.length>6&&level<.5)return true;
  busy.push(t+1.1);
  const src=ac.createBufferSource(),g=ac.createGain(),crash=kind==='crunch';
  src.buffer=b;src.playbackRate.value=(name==='furnace'?.8:name==='slam'?.78:1)*(.9+Math.random()*.2);
  g.gain.value=(crash?.9:.95)*level;src.connect(g);g.connect(output);src.start(t);
  if(sampleMap[name])playBuffer(sampleMap[name],output,.3*level);
  if(!crash&&level>.3&&bed){
   bed.gain.cancelScheduledValues(t);
   bed.gain.setTargetAtTime(1-.6*Math.min(1,level),t,.012);bed.gain.setTargetAtTime(1,t+.3,.3);
  }
  return true;
 }
 // The crackle of whatever burns nearby, as one quiet loop.
 function fire(level,pan=0){
  if(!on||ac?.state!=='running'||!painted.blaze)return;
  const t=ac.currentTime;
  if(t-lastFlame<.05||!flame&&level<.01)return;
  lastFlame=t;
  if(!flame){
   const loop=ac.createBufferSource();loop.buffer=painted.blaze;loop.loop=true;
   flame=ac.createGain();flame.gain.value=0;loop.connect(flame);
   if(ac.createStereoPanner){flameSide=ac.createStereoPanner();flame.connect(flameSide);flameSide.connect(mix);}else flame.connect(mix);
   loop.start();
  }
  flame.gain.setTargetAtTime(.5*Math.min(1,Math.max(0,level)),t,.12);
  flameSide?.pan.setTargetAtTime(Math.max(-1,Math.min(1,pan)),t,.12);
 }
 // The engines of the nearest taxiing jet, as one loop. The recording carries
 // a spare .15 s at each end, so the padding some decoders add can't click.
 function turbine(level,pan=0,power=.5){
  if(!on||ac?.state!=='running')return;
  const t=ac.currentTime;
  if(t-lastWhine<.05||!whine&&level<.01)return;
  lastWhine=t;
  if(!whine){
   const buf=buffers['fm-sfx-turbine'];
   if(!buf){ensureSample('fm-sfx-turbine');return;}
   whineLoop=ac.createBufferSource();whineLoop.buffer=buf;whineLoop.loop=true;
   if(buf.duration>1){whineLoop.loopStart=.15;whineLoop.loopEnd=buf.duration-.15;}
   whine=ac.createGain();whine.gain.value=0;whineLoop.connect(whine);
   if(ac.createStereoPanner){whineSide=ac.createStereoPanner();whine.connect(whineSide);whineSide.connect(mix);}else whine.connect(mix);
   whineLoop.start();
  }
  whine.gain.setTargetAtTime(.5*Math.min(1,Math.max(0,level)),t,.12);
  whineSide?.pan.setTargetAtTime(Math.max(-1,Math.min(1,pan)),t,.12);
  whineLoop.playbackRate?.setTargetAtTime?.(.82+.36*Math.min(1,Math.max(0,power)),t,.4);
 }
 // Continuous living-world ambient bed (wind, rain, surf, insects, hum),
 // built lazily and muffled under bridges, tunnels and roofs.
 function ambient(opts={}){
  if(!on||ac?.state!=='running'||!ac.createBiquadFilter||!ac.createBufferSource||!bed)return;
  const t=ac.currentTime;
  if(t-lastAmb<.06)return;
  lastAmb=t;
  const unit=v=>Number.isFinite(v)?Math.min(1,Math.max(0,v)):0;
  const wind=unit(opts.wind),rain=unit(opts.rain),surf=unit(opts.surf),night=unit(opts.night),hum=unit(opts.hum),cover=unit(opts.shelter);
  setCover(cover);
  const surfPan=Number.isFinite(opts.surfPan)?Math.min(1,Math.max(-1,opts.surfPan)):0;
  if(!ambLp){
   if(!painted.windBed)return;
   ambLp=ac.createBiquadFilter();ambLp.type='lowpass';ambLp.Q.value=.6;ambLp.frequency.value=6200;
   ambLp.connect(bed);
   ambWindFilter=ac.createBiquadFilter();ambWindFilter.type='lowpass';ambWindFilter.Q.value=.9;ambWindFilter.frequency.value=420;
   ambWindGain=ac.createGain();ambWindGain.gain.value=0;
   const src=ac.createBufferSource();src.buffer=painted.windBed;src.loop=true;
   src.connect(ambWindFilter);ambWindFilter.connect(ambWindGain);ambWindGain.connect(ambLp);src.start();
  }
  const startBed=(name,gainRef,pan=false)=>{
   if(!painted[name])return gainRef;
   const g=ac.createGain();g.gain.value=0;
   const src=ac.createBufferSource();src.buffer=painted[name];src.loop=true;
   src.connect(g);
   if(pan&&ac.createStereoPanner){
    ambSurfPan=ac.createStereoPanner();g.connect(ambSurfPan);ambSurfPan.connect(ambLp);
   }else g.connect(ambLp);
   src.start();return g;
  };
  if(rain>.01&&!ambRainGain)ambRainGain=startBed('rainBed',ambRainGain);
  if(surf>.01&&!ambSurfGain)ambSurfGain=startBed('surfBed',ambSurfGain,true);
  if(night>.01&&!ambNightGain)ambNightGain=startBed('nightBed',ambNightGain);
  if(hum>.01&&!ambHumGain)ambHumGain=startBed('humBed',ambHumGain);
  ambLp.frequency.setTargetAtTime(6200-cover*5620,t,.14);
  ambWindFilter.frequency.setTargetAtTime(260+wind*440,t,.16);
  ambWindGain.gain.setTargetAtTime(wind>.01?(.035+.145*wind)*(1-cover*.55):0,t,.14);
  ambRainGain?.gain.setTargetAtTime(rain>.01?.15*rain*(1-cover*.50):0,t,.14);
  ambSurfGain?.gain.setTargetAtTime(surf>.01?.13*surf*(1-cover*.40):0,t,.16);
  ambSurfPan?.pan.setTargetAtTime(surfPan,t,.2);
  ambNightGain?.gain.setTargetAtTime(night>.01?.03*night*(1-cover*.65):0,t,.18);
  ambHumGain?.gain.setTargetAtTime(hum>.01?.085*hum*(1+cover*.25):0,t,.16);
 }
 function duckMusic(t,duration){
  if(bgmGain&&ac&&(synthNode||bgm&&bgm===wiredPlayer)){
   bgmGain.gain.cancelScheduledValues(t);
   bgmGain.gain.setTargetAtTime(MUSIC_DUCK*mixer.music,t,.04);
   bgmGain.gain.setTargetAtTime(MUSIC_LEVEL*mixer.music,t+Math.max(1.35,duration-.15),.18);
  }else if(bgm&&musicOn){
   const el=bgm;el.volume=.10*mixer.music;
   if(typeof setTimeout==='function')setTimeout(()=>{if(bgm===el&&musicOn&&el!==wiredPlayer)el.volume=.28*mixer.music;},Math.max(1400,duration*1000));
  }
 }
 // Dialogue is streamed on demand. Discard a late download if the scene changes.
 let callId=0,spoken=null;
 function cancelDialogue(){
  ++callId;queuedVoice=null;lastVoice=-10;
  if(spoken){try{spoken.stop();}catch(_){}spoken=null;}
  if(voiceTimer){clearTimeout(voiceTimer);voiceTimer=null;}
 }
 async function dialogue(name){
  if(!on||hiddenNow||ac?.state!=='running')return;
  const ticket=++callId,at=ac.currentTime,key='vo-'+name;
  if(!buffers[key])await ensureSample(key);
  if(ticket===callId&&buffers[key]&&ac.currentTime-at<2)voice(name);
 }
 function playVoiceNow(name){
  if(!on||ac?.state!=='running')return false;
  if(!buffers['vo-'+name])return false;
  lastVoice=ac.currentTime+Math.max(0,(buffers['vo-'+name].duration||0)-1.1);
  if(musicOn)duckMusic(ac.currentTime,buffers['vo-'+name].duration||0);
  return playBuffer('vo-'+name,vox,.92);
 }
 function voice(name){
  if(!on||ac?.state!=='running')return false;
  const key='vo-'+name;
  if(!buffers[key]){ensureSample(key);return false;}
  const t=ac.currentTime,wait=1.1-(t-lastVoice);
  if(wait>0){
   const pri=voicePriority(name);
   if(typeof setTimeout==='function'&&(!queuedVoice||pri>=queuedVoice.pri)){
    queuedVoice={name,pri};
    if(!voiceTimer)voiceTimer=setTimeout(()=>{
     voiceTimer=null;const q=queuedVoice;queuedVoice=null;
     if(q&&on&&!hiddenNow)playVoiceNow(q.name);
    },Math.ceil((wait+.02)*1000));
    return true;
   }
   return false;
  }
  return playVoiceNow(name);
 }
 function stopSynthBgm(){
  if(synthNode){try{synthNode.stop();}catch(_){}synthNode=null;}
 }
 function pauseMedia(){
  ++mediaTicket;
  if(bgm&&mediaPlaying){try{bgm.pause();}catch(_){}}
  mediaPlaying=false;
 }
 function dropMedia(){
  pauseMedia();
  // Browsers can retain every media element attached to an AudioContext,
  // even after disconnect(). Keep just one wired player and unload its
  // old resource. A preview, pause or mute only pauses the current song.
  const retired=bgm;
  bgm=null;mediaKey=null;
  if(retired){
   if(retired===wiredPlayer)retired.onended=retired.onerror=null;
   retired.removeAttribute?.('src');retired.load?.();
  }
 }
 function startSynthBgm(key){
  if(!ac||!ac.createBuffer||!ac.createBufferSource||!musicOn||hiddenNow||ac.state!=='running')return false;
  if(synthNode)return true;
  try{
   if(!synthBufs[key]){
    const data=paintTrack(key),b=ac.createBuffer(2,data[0].length,RATE);
    data.forEach((x,i)=>b.getChannelData(i).set(x));
    synthBufs[key]=b;
   }
   const src=ac.createBufferSource();src.buffer=synthBufs[key];src.loop=true;
   src.connect(bgmGain);src.start(ac.currentTime);synthNode=src;
   return true;
  }catch(_){return false;}
 }
 // A worker installed during play can miss the first songs, including a
 // newly added track that the previous build did not know how to cache.
 const offline=root.navigator?.serviceWorker,playedSongs=new Set();
 if(offline?.controller)offline.addEventListener?.('controllerchange',()=>{
  for(const url of playedSongs)offline.controller?.postMessage({type:'save-song',url});
 });
 function playMedia(key){
  if(typeof root.Audio!=='function'){musicOn=false;return;}
  if(!bgm||mediaKey!==key){
   dropMedia();
   try{
    if(wiredPlayer){bgm=wiredPlayer;bgm.src=trackUrl(key);}
    else{bgm=new root.Audio(trackUrl(key));bgm.volume=.28*mixer.music;}
    bgm.loop=true;mediaKey=key;
   }
   catch(_){musicOn=false;return;}
  }
  wireBgm(bgm);
  if(mediaPlaying)return;
  const el=bgm,id=++mediaTicket;
  mediaPlaying=true;
  const failed=()=>{
   // A rejection from a track we already stopped must not cancel the new one.
   if(id!==mediaTicket||bgm!==el)return;
   mediaPlaying=false;
   if(skip===key){skip=null;unavailable=key;track();}
   else if(key.startsWith('fm-')||key.startsWith('signal-')||key.startsWith('night-')||tuning===key){unavailable=key;track();}
   else if(key===battle){battle=null;track();}
   else musicOn=false;
  };
  el.onerror=failed;
  // The same media element may have a different source by the time play()
  // resolves. Save its URL now and remember it only on successful playback.
  const controller=offline?.controller;
  const song=offline?.ready&&/^(fm|signal|night)-/.test(key)?el.src:null;
  // Once the rematch intro finishes, give the arena its turn on the air.
  el.loop=!(tuning==='auto'&&!skip&&key==='bgm-grudge');
  el.onended=()=>{
   if(id!==mediaTicket||bgm!==el||el.loop)return;
   battle=null;track();
  };
  try{
   const p=el.play();if(p?.catch)p.catch(failed);
   if(song)Promise.resolve(p).then(()=>{
    if(playedSongs.has(song))return;
    playedSongs.add(song);
    if(!controller||controller!==offline.controller)
     return offline.ready.then(reg=>reg.active?.postMessage({type:'save-song',url:song}));
   }).catch(()=>{});
  }catch(_){failed();}
 }
 function syncMusic(){
  if(!musicOn||hiddenNow||previewing){stopSynthBgm();pauseMedia();return;}
  if(synthTracks.has(bgmTrack)){
   if(ac?.state==='running'){
    // Stop the temporary media fallback before starting the synthesized loop.
    if(bgm)dropMedia();
    if(startSynthBgm(bgmTrack))return;
    musicContextFailed=true;
   }
   // While the context unlocks, keep an existing fallback playing. A
   // browser without Web Audio can also use the ordinary background track.
   if(!musicContextFailed&&ac?.createBuffer&&ac.createBufferSource)return;
   stopSynthBgm();playMedia('bgm');return;
  }
  stopSynthBgm();playMedia(bgmTrack);
 }
 function prepareMusic(){
  if(musicOn&&!hiddenNow&&synthTracks.has(bgmTrack)&&!ac&&Context){
   try{openContext();}catch(_){musicContextFailed=true;}
  }
  // A previously wired MP3 also needs the context after a tab was hidden
  // with both switches off. Start media within the click while it resumes.
  if(!hiddenNow&&(on||musicOn)&&ac&&ac.state!=='running')
   resumeContext().catch(()=>{musicContextFailed=true;syncMusic();});
  syncMusic();
 }
 function setHidden(hid){
  hiddenNow=!!hid;
  if(hiddenNow){
   cancelDialogue();flush();stopSynthBgm();pauseMedia();suspendContext();
  }else prepareMusic();
 }
 function setDuel(tied=false){skip=null;battle=tied?'night-overtime':'bgm-duel';track();}
 function highlight(){
  if(tuning!=='auto'||battle==='signal-laststop')return;
  skip=null;battle='night-press';track();
 }
 function setArena(id,theme){
  skip=null;
  sprinting=theme==='sprint';
  battle=theme==='grudge'?'bgm-grudge':['deciding','callout','laststop'].includes(theme)?'signal-'+theme:null;
  unavailable=null;
  arenaSpace=SPACE[id]?id:'mall';tuneSpace();
  loadArenaSamples();
  home=id==='suburbs'?'bgm-suburbs':synthTracks.has(id)?id:'bgm';track();
 }
 // Boss waves have their own music, then the arena's track returns.
 function setBoss(v){
  if(bossOn!==!!v)skip=null;
  bossOn=!!v;
  loadArenaSamples();track();
 }
 function loadArenaSamples(){
  if(!on)return;
  ensureSample(fmSample(showSounds[arenaSpace]));
  if(arenaSpace==='suburbs'){ensureSample('vo-hillcrest');ensureSample('vo-airtime');}
  if(arenaSpace==='airport')for(const k of ['vo-redeye','vo-mayday','vo-engines','fm-sfx-jetblast','fm-sfx-touchdown','fm-sfx-turbine'])ensureSample(k);
  if(bossOn){
   for(const k of ['sfx-mark','sfx-stoke','sfx-furnace','sfx-rare','vo-warden','vo-warden2','vo-surveyor','vo-surveyor2','vo-kiln','vo-kiln2'])ensureSample(k);
  }
 }
 function track(){
  const classic=bossOn?'bgm-boss':battle==='night-overtime'?'bgm-duel':battle?.startsWith('signal-')||battle==='night-press'?home:battle||home;
  const automatic=bossOn?'fm-boss':battle||(sprinting?'fm-sprint':'fm-'+arenaSpace);
  const wanted=skip||(tuning==='classic'?classic:tuning==='auto'?automatic:tuning);
  const next=wanted===unavailable?(bossOn?'bgm-boss':home):wanted;
  if(next===bgmTrack){
   if(bgm)bgm.loop=!(tuning==='auto'&&!skip&&next==='bgm-grudge');
   return;
  }
  bgmTrack=next;musicContextFailed=false;
  stopSynthBgm();dropMedia();prepareMusic();
  onTrack?.();
 }
 let onTrack;
 function toggleMusic(){
  musicOn=!musicOn;
  if(musicOn){musicContextFailed=false;unavailable=null;track();prepareMusic();}
  else{stopSynthBgm();pauseMedia();}
  return musicOn;
 }
 return {toggle,toggleMusic,setVolume,setStation,preview,signalFx,nightFx,warmNight,highlight,recordBus,get skipping(){return !!skip;},get trackKey(){return bgmTrack;},set onTrack(fn){onTrack=fn;},setArena,setDuel,setBoss,setHidden,voice,dialogue,cancelDialogue,engine,effect,fire,turbine,ambient,get enabled(){return on;},get musicEnabled(){return musicOn;}};
}
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&root instanceof DedicatedWorkerGlobalScope){
 root.onmessage=({data})=>{
  for(const [name,seed] of data){
   const channels=paint(name,seed);
   root.postMessage({name,channels},channels.map(ch=>ch.buffer));
  }
  root.postMessage(null);
 };
 return;
}
const api={create,station,specials,paint,paintTrack,sheets,loud,voices,cues,reach,RATE};
if(typeof module==='object')module.exports=api;else root.LCRAudio=api;
})(typeof globalThis==='object'?globalThis:this);
