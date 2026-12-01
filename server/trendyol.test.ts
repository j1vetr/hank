import { test } from "node:test";
import assert from "node:assert/strict";
import { channelPrice, cents, defaults, digest, quantity, minimalStockEvents, normalizeRemote, validAttribute } from "./trendyol/domain";
import type { TyRule } from "../shared/trendyol";

const rule=(patch:Partial<TyRule>={}):TyRule=>({id:"general",name:"Genel",scope:"general",targetId:null,priority:0,percent:"0",fixed:"0",fixedPrice:null,rounding:"cent",...patch});
test("Trendyol yüzde, TL ve yuvarlama sırası kuruş hassasiyetinde hesaplanır",()=>{
  assert.equal(channelPrice("1000",[],"p",[rule({percent:"25",fixed:"50"})],defaults).price,"1300.00");
  assert.equal(channelPrice("99.99",[],"p",[rule({percent:"10",fixed:"0.01"})],defaults).price,"110.00");
  assert.equal(channelPrice("10.95",[],"p",[rule({rounding:"up_90"})],defaults).price,"11.90");
  assert.equal(channelPrice("10.90",[],"p",[rule({rounding:"up_90"})],defaults).price,"10.90");
  assert.equal(channelPrice("10",[],"p",[rule({fixed:"-1",rounding:"up_99"})],defaults).price,"9.99");
});
test("Ürün istisnası kategoriye ve genele üstündür, oranlar birleşmez",()=>{
  const rules=[rule({percent:"90"}),rule({id:"c",scope:"category",targetId:"c",priority:2,percent:"25"}),rule({id:"p",scope:"product",targetId:"p",fixedPrice:"700"})];
  assert.equal(channelPrice("1000",["c"],"p",rules,defaults).price,"700.00");
  assert.equal(channelPrice("1000",["c"],"other",rules,defaults).price,"1250.00");
  assert.equal(channelPrice("1000",[],"other",rules,defaults).price,"1900.00");
});
test("Çok kategori çakışması gizli sıralamayla çözülmez",()=>{
  const rules=[rule({id:"a",scope:"category",targetId:"a",priority:5,percent:"20"}),rule({id:"b",scope:"category",targetId:"b",priority:5,percent:"30"})];
  assert.throws(()=>channelPrice("1000",["a","b"],"p",rules,defaults),/öncelik/);
  rules[1].priority=6;
  assert.equal(channelPrice("1000",["a","b"],"p",rules,defaults).price,"1300.00");
});
test("Sıfır, negatif, bozuk ve güvenlik sınırı dışındaki fiyat bloke edilir",()=>{
  for (const base of ["0","-1","NaN","12.345","1e5"]) assert.throws(()=>channelPrice(base,[],"p",[],defaults));
  assert.throws(()=>channelPrice("1000",[],"p",[rule({percent:"-100"})],defaults));
  assert.throws(()=>channelPrice("1000",[],"p",[rule({percent:"-101"})],defaults));
  assert.throws(()=>channelPrice("1000",[],"p",[],{minPrice:"1",maxPrice:"900"}));
  assert.equal(cents("999999.99"),99999999n);
});
test("Stok güvenlik payı, etkinlik ve platform üst sınırını uygular",()=>{
  assert.equal(quantity(3,true,1,20000),2);
  assert.equal(quantity(-5,true,1,20000),0);
  assert.equal(quantity(10,false,0,20000),0);
  assert.equal(quantity(50000,true,0,50000),20000);
  assert.equal(quantity(10,true,2,5),5);
});
test("JSONB anahtar sırası değişimi onay imzasını geçersiz kılmaz",()=>{
  assert.equal(digest({a:1,b:{c:2,d:3}}),digest({b:{d:3,c:2},a:1}));
  assert.notEqual(digest({a:[1,2]}),digest({a:[2,1]}));
});
test("Stok olayları yalnızca kalıcı birim kimliğini ve gerekli alanları taşır",()=>{
  const events=minimalStockEvents({content:[{orderNumber:"o",orderDate:100,lastModifiedDate:200,customerEmail:"private@example.invalid",shipmentAddress:{name:"Private"},
    lines:[{id:7,barcode:"b",quantity:2,orderLineItemStatusName:"Created",discountDetails:[{lineItemId:11},{lineItemId:12}]}]}]});
  assert.equal(events.length,2);
  assert.deepEqual(events.map(e=>e.itemId),["11","12"]);
  assert(!JSON.stringify(events).includes("private"));
  assert(!JSON.stringify(events).includes("shipmentAddress"));
  assert.throws(()=>minimalStockEvents({lines:[]}),/biçimi/);
});
test("Bilinmeyen birim kimliği tahmin edilmez ve API V2 cevapları normalleştirilir",()=>{
  const [e]=minimalStockEvents({orderNumber:"o",orderDate:100,lastModifiedDate:200,lines:[{id:1,barcode:"b",quantity:1}]});
  assert.equal(e.itemId,null);
  const [v]=normalizeRemote({content:[{contentId:20,brand:{id:1},category:{id:2},productMainId:"model",title:"Title",variants:[{barcode:"b",onSale:true,price:{salePrice:150},stock:{quantity:5}}]}]},true);
  assert.equal(v.status,"live"); assert.equal(v.contentId,"20"); assert.equal(v.quantity,5);
  assert(validAttribute({attributeId:47,attributeValue:"Siyah"}));
  assert(!validAttribute({attributeId:47,attributeValue:"Siyah",attributeValueIds:[1]}));
});
