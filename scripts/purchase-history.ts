import { readFileSync } from "node:fs";
import { finding, intake, type Finding, type Project } from "../lib/projects/model.ts";
import { legacyIds } from "../lib/projects/links.ts";

type Reference=keyof typeof legacyIds;
const read=(ref:Reference,path:string)=>readFileSync(new URL("../data/"+ref+"/"+path,import.meta.url));
const text=(ref:Reference,path:string)=>read(ref,path).toString("utf8");
const normalize=(value:string)=>value.replace(/\s+/g," ").trim();

function build(ref:Reference,title:string,brief:string,firstDate:string,replyDate:string,
               offers:Finding[],revision:Finding):Project {
  const quotes=offers.map((_,i)=>{
    const vendor=String.fromCharCode(65+i);
    const folder=ref==="RFQ-001" && i===0?"text-only":"01-quotes";
    return text(ref,folder+"/"+vendor+"-V1.txt");
  });
  intake.parse({title,brief,quotes});
  const raw=text(ref,"03-update/A-V2.txt");
  const validate=(entry:Finding,sources:string[])=>{
    const row=finding.parse(entry);
    for(const quote of row.evidence){
      if(!sources.some(s=>normalize(s).includes(normalize(quote))))throw new Error(ref+" 引文不匹配 · "+row.name+" · "+quote);
    }
    return row;
  };
  const initial=offers.map((entry,i)=>validate(entry,[quotes[i]]));
  const next=validate(revision,[quotes[0],raw]);
  if(!next.evidence.some(q=>normalize(raw).includes(normalize(q))))throw new Error("缺少回函引文");
  return {
    id:legacyIds[ref],revision:0,title,brief,quotes,updated:replyDate,pending:null,deliveries:{},
    requestOriginal:text(ref,"00-request/"+ref+".txt"),
    attachments:ref==="RFQ-001"?[{index:0,filename:"A-V1.pdf",pdfBase64:read(ref,"01-quotes/A-V1.pdf").toString("base64")}]:[],
    rounds:[
      {time:firstDate,results:initial},
      {time:replyDate,results:[next,...initial.slice(1)],update:{index:0,raw}},
    ],
  };
}

// Source dates are retained at day precision. Mutually exclusive alternative replies are not history.
export function purchaseHistory(expanded=true):Project[]{
  const base={currency:"USD",units:30,extrasMinor:0,failures:[],questions:[],email:""};
  const machine:Finding={
    ...base,name:"Fieldstone Equipment",unitMinor:47500,
    terms:"FS-10D，标配 500 mm。每台 390 美元，升级至 650 mm 另付 85 美元。生产 30 天，整机质保未说明。",
    questions:["整机质保能否达到 12 个月？30 台的升级费是否有折扣？"],
    email:text("RFQ-001","02-clarification/Buyer-to-A.txt"),
    evidence:["USD 390 per unit including the standard 500 mm rotary attachment.","Upgrade to 650 mm for an additional USD 85 per unit.","30 calendar days from order confirmation"],
  };
  const machinery=build("RFQ-001","30 台柴油微耕机采购",
    "一次采购 30 台 10 HP 柴油微耕机，单一供应商，旋耕幅宽至少 650 mm。FOB 宁波，生产不超过 35 天，整机质保至少 12 个月。按 1 美元兑 7 元人民币比较，合格方案成本优先。",
    "2026-09-09","2026-09-11",[
      machine,
      {...base,name:"Bracken Works",unitMinor:48000,terms:"BW10 含 650 mm 附件。生产 25 天，含附件的整机质保 18 个月。",
        evidence:["USD 480 per set","one 650 mm rotary attachment","Production takes 25 calendar days","18 months, including the attachment."]},
      {...base,name:"Cedarline Machinery",currency:"CNY",units:30,minimumUnits:50,unitMinor:315000,
        terms:"CL-10 含 650 mm 附件，生产 30 天，整机质保 12 个月。50–99 台每台 CNY 3,150，100 台起每台 CNY 2,990。",
        failures:["最低订购 50 台，最小订单 CNY 157,500，折合 USD 22,500，超过预算。"],
        evidence:["minimum of 50 sets per order and cannot make an exception for this run.","50 to 99 sets CNY 3,150 per complete set","100+ sets CNY 2,990 per complete set"]},
      {...base,name:"Driftwood Tools",unitMinor:45000,terms:"DT10 含 650 mm 附件，整机质保 12 个月。原有 30 天交期不适用于本单。",
        failures:["本单生产需 50 天，超出要求 15 天。"],
        evidence:["USD 450 per machine","production for this order will take 50 calendar days from confirmation.","Our standard 12-month warranty covers the complete machine."]},
    ...(expanded ? [
      {...base,"name": "宁波青屿农机", "unitMinor": 48600, "terms": "QY-10 含 680 mm 附件和木箱，22 天生产，整机质保 24 个月。", "evidence": ["每台 USD 486", "含 680 mm 旋耕总成", "22 个自然日完成生产", "整机含附件保修 24 个月"]},
      {...base,"name": "川岭动力（重庆）", "unitMinor": 42600, "terms": "CLD-10 含 650 mm 附件，生产 28 天。仅确认发动机保修 18 个月。", "evidence": ["USD 426/台", "发动机保修 18 个月", "变速箱及旋耕总成的保障范围还在向工厂确认"], "questions": ["整机及旋耕附件能否保修至少 12 个月？"], "email": "您好，关于 30 台 CLD-10，请书面确认变速箱、旋耕附件在内的整机能否保修至少 12 个月，并说明除外条款。谢谢！"},
      {...base,"name": "Redgum Rural Supply", "unitMinor": 41800, "terms": "RG-10 含 650 mm 附件，生产 26 天，整机保修 18 个月。", "evidence": ["USD 418 each", "EXW Hangzhou only", "We cannot quote FOB Ningbo for this lot."], "failures": ["只接受杭州工厂交货，提货和报关费由买方承担，不符合宁波 FOB 条款。"]},
      {...base,"name": "澜禾机械（常州）", "unitMinor": 50600, "terms": "LH-10 每台 458 美元，加 48 美元升级到 650 mm，32 天生产，整机保修 18 个月。", "evidence": ["每台 USD 458", "改为 650 mm 需每台加 USD 48", "此优惠不适用于本次 30 台"], "failures": ["含必需升级后总额 USD 15,180，超过预算 USD 180。"]},
    ] : []),
    ],{...base,name:machine.name,unitMinor:44000,terms:"FS-10D 每台 390 美元，650 mm 升级费降至 50 美元。整机质保已确认 12 个月，生产 30 天。",
      evidence:[machine.evidence[0],machine.evidence[2],"We confirm a 12-month warranty for the complete machine.","from USD 85 to USD 50 per unit."]});

  const retail={...base,currency:"AUD",units:12000};
  const print:Finding={
    ...retail,name:"Saltfern Print",unitMinor:74,extrasMinor:36000,
    terms:"每套 AUD 0.74，含信封和普通配送，制版费每单 AUD 360。11 月 16 日发运，普通运输时效仅为预计。",
    questions:["能否承诺在 11 月 20 日前（含当天）一次送齐 12,000 套？需要多少额外运费？"],
    email:text("RFQ-002","02-clarification/Buyer-to-A.txt"),
    evidence:["AUD 0.74 per set, including the matching envelope.","compulsory die setup charge of AUD 360 once per order","Standard freight normally takes three to five business days."],
  };
  const cards=build("RFQ-002","12,000 套生日贺卡补货",
    "WQ-27 立体生日贺卡，每套含配套信封。只采购 12,000 套，单一供应商，须明确承诺 2026 年 11 月 20 日或之前整批送达墨尔本仓库。按澳元未税到仓总额比较，含全部必付费用。",
    "2026-10-07","2026-10-09",[
      print,
      {...retail,name:"Paper Kite Studio",units:500,unitMinor:1944,terms:"每包 24 套，500 包，含信封、制版及配送。承诺 11 月 18 日整批到仓。",
        evidence:["AUD 19.44 per pack of 24 sellable sets, ex GST.","For your 500 packs we guarantee delivery in one shipment to your Melbourne warehouse on 18 November 2026.","Tooling and delivery are included."]},
      {...retail,name:"Blue Finch Press",unitMinor:68,minimumUnits:15000,
        terms:"每套含信封。15,000 套起每套 AUD 0.68，30,000 套起 AUD 0.61。最小订单承诺 11 月 12 日到仓。",
        failures:["最低订购 15,000 套，最小订单 AUD 10,200，数量和预算均超限。"],
        evidence:["We cannot accept a run of 12,000.","15,000 to 29,999 sets AUD 0.68","30,000 sets and above AUD 0.61"]},
    ...(expanded ? [
      {...retail,"name": "苏州栖纸印务", "unitMinor": 7950, "terms": "120 箱，每箱 100 套，另计制版费 300 澳元。保证 11 月 16 日整批到仓。", "evidence": ["每箱 AUD 79.50", "本单 120 箱共 12,000 套", "一次性制版费 AUD 300", "保证 2026 年 11 月 16 日一次送齐至墨尔本仓库"], "units": 120, "extrasMinor": 30000},
      {...retail,"name": "Harbour Fold Co.", "unitMinor": 76, "terms": "含信封、制版及运费，11 月 13 日到 8,000 套，19 日到余下 4,000 套。", "evidence": ["AUD 0.76 per set ex GST", "We cannot consolidate these two shipments."], "failures": ["只能分两批送货，不符合一次到齐要求。"]},
      {...retail,"name": "深圳棠页包装", "unitMinor": 77, "terms": "普通配送含运费，制版费 120 澳元。11 月 18 日仅为预计到仓日期。", "evidence": ["每套 AUD 0.77", "制版费 AUD 120", "预计 11 月 18 日到仓，暂无法保证具体到仓日"], "extrasMinor": 12000, "questions": ["能否保证 11 月 20 日前整批到仓？加急费是多少？"], "email": "您好，请确认 12,000 套 WQ-27 能否在 11 月 20 日或之前一次送达墨尔本仓库。如需加急，请列出未税加价及保证到仓日期。"},
      {...retail,"name": "Koru Letterpress", "unitMinor": 70, "terms": "11 月 14 日一次到仓，包含制版与配送，单价只覆盖贺卡。", "evidence": ["AUD 0.70 each ex GST", "Matching envelopes are unavailable for this production run."], "failures": ["无法提供配套信封，不构成完整销售套装。"]},
      {...retail,"name": "墨尔本南径印刷", "unitMinor": 1620, "terms": "每包 20 套，共 600 包。另收模切费 190 澳元和配送费 160 澳元。11 月 17 日整批到仓。", "evidence": ["600 包每包 AUD 16.20", "一次性模切费 AUD 190", "仓库派送费每单 AUD 160"], "units": 600, "extrasMinor": 35000, "failures": ["含两项必付费用后合计 AUD 10,070，超预算 AUD 70。"]},
    ] : []),
    ],{...retail,name:print.name,unitMinor:74,extrasMinor:60000,
      terms:"每套 AUD 0.74，含信封。制版费 AUD 360，加急运费 AUD 240，保证 11 月 20 日整批到仓。普通配送仍无到仓保证。",
      evidence:[...print.evidence.slice(0,2),"We guarantee a single delivery of all 12,000 sets to your Melbourne warehouse on 20 November 2026 with priority freight.","This adds AUD 240 per order, ex GST, on top of our earlier offer."]});
  return [machinery,cards];
}
