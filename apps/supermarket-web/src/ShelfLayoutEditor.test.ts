import { describe,it,expect } from "vitest";
import { translateShelf, type ShelfDraft } from "./ShelfLayoutEditor";
const draft:ShelfDraft={zone_id:'fruit-zone',code:'F01',name:'',map_x:240,map_y:140,width:150,height:100,approach_x:240,approach_y:220,active:true};
describe('shelf dragging',()=>{
 it('moves the shelf and its pickup point together',()=>{const moved=translateShelf(draft,10,-5,480,300);expect([moved.map_x,moved.map_y,moved.approach_x,moved.approach_y]).toEqual([250,135,250,215]);});
 it('clamps both the shelf and pickup point to the canvas',()=>{const moved=translateShelf(draft,900,900,480,300);expect(moved.map_x+moved.width/2).toBeLessThanOrEqual(480);expect(moved.map_y+moved.height/2).toBeLessThanOrEqual(300);expect(moved.approach_y).toBe(300);expect(moved.approach_y-moved.map_y).toBe(80);const low=translateShelf(draft,-900,-900,480,300);expect(low.map_x-low.width/2).toBeGreaterThanOrEqual(0);expect(low.map_y-low.height/2).toBeGreaterThanOrEqual(0);});
});
