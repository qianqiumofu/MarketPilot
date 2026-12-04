import type { ShelfModel } from "@marketpilot/contracts";
export const shelfModels:{id:ShelfModel;name:string;width:number;height:number;hint:string}[]=[
 {id:'standard',name:'标准货架',width:100,height:60,hint:'通用商品陈列'},
 {id:'compact',name:'紧凑货架',width:70,height:40,hint:'小空间补充陈列'},
 {id:'long',name:'长条货架',width:160,height:50,hint:'同类商品集中摆放'},
 {id:'cold',name:'冷藏柜',width:120,height:60,hint:'冷鲜、乳品陈列'},
 {id:'island',name:'圆形陈列台',width:80,height:80,hint:'水果、促销展示'},
 {id:'bakery',name:'烘焙展示台',width:100,height:60,hint:'面包糕点陈列'},
];
