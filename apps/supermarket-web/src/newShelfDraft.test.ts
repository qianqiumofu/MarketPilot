import {describe,it,expect} from "vitest";
import {newShelfDraft} from "./newShelfDraft";
import type {Shelf,Zone} from "@marketpilot/contracts";
const zone:Zone={id:'dairy-zone',name:'乳品区',map_x:0,map_y:0,kind:'wall_cold',detail_width:480,detail_height:300};
const shelf:Shelf={id:'dairy1',zone_id:zone.id,code:'DAIRY-01',name:'',map_x:240,map_y:80,width:350,height:70,approach_x:240,approach_y:150,active:true,sections:[]};
describe('new shelf draft',()=>{
 it('keeps the chosen zone and avoids existing shelves and codes',()=>{
  const result=newShelfDraft(zone,[shelf]);expect(result.hasSpace).toBe(true);expect(result.draft.zone_id).toBe('dairy-zone');expect(result.draft.code).toBe('DAIRY-02');
  const d=result.draft;expect(Math.abs(d.map_x-shelf.map_x)>=(d.width+shelf.width)/2+24||Math.abs(d.map_y-shelf.map_y)>=(d.height+shelf.height)/2+24).toBe(true);
 });
 it('keeps entered metadata when changing zone and handles a full zone',()=>{
  const original=newShelfDraft(zone,[]).draft;const moved=newShelfDraft({...zone,id:'meat-zone'},[],{...original,name:'新增展示',code:'CUSTOM'});expect(moved.draft.code).toBe('CUSTOM');expect(moved.draft.name).toBe('新增展示');expect(moved.draft.zone_id).toBe('meat-zone');
  const full={...shelf,map_x:240,map_y:150,width:480,height:300};expect(newShelfDraft(zone,[full]).hasSpace).toBe(false);
 });
});

it('uses the established short prefix, increments the highest suffix and respects legacy codes',()=>{
 const fruit={...zone,id:'fruit-zone'};
 const existing=[{...shelf,zone_id:fruit.id,code:'F-01'},{...shelf,id:'legacy',zone_id:fruit.id,code:'FRUIT-03'}];
 expect(newShelfDraft(fruit,existing).draft.code).toBe('F-04');
 const vegetable={...zone,id:'vegetable-zone'};expect(newShelfDraft(vegetable,[{...shelf,code:'V-03'}]).draft.code).toBe('V-04');
 const generated=newShelfDraft(fruit,existing).draft;expect(newShelfDraft({...zone,id:'aquatic-zone'},[],generated).draft.code).toBe('A-01');
});
