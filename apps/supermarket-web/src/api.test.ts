import { describe, expect, it } from "vitest";
import { json } from "./api";
describe("supermarket api helper",()=>{it("serializes a request",()=>{expect(json({category_id:"fruit"}).body).toBe('{"category_id":"fruit"}')})});