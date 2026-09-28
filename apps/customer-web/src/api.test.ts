import { describe, expect, it } from "vitest";
import { json } from "./api";
describe("customer api helper",()=>{it("serializes a message",()=>{expect(json({message:"推荐鱼类"}).method).toBe("POST")})});