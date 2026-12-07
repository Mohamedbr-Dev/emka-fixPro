import accountErrors from "../src/accountErrors";
import { ApiError } from "../src/api";

const t = (key: string) => `<${key}>`;

describe("accountErrors", () => {
  it("names each refused field", () => {
    expect(accountErrors(new ApiError(400, { email: ["x"], numidentif: ["y"] }), t)).toEqual({
      email: "<signup.error.email>",
      numidentif: "<signup.error.numidentif>",
    });
  });

  it("says why a password is refused", () => {
    const error = new ApiError(400, { password: ["x"], password_codes: ["password_too_short", "password_too_common"] });
    expect(accountErrors(error, t)).toEqual({ password: "<signup.error.password_too_short> <signup.error.password_too_common>" });
  });

  it("says when no registered employee matches", () => {
    expect(accountErrors(new ApiError(400, { code: "not_registered" }), t)).toEqual({ form: "<signup.error.not_registered>" });
  });

  it("keeps what belongs to no field for the whole form", () => {
    expect(accountErrors(new ApiError(0), t)).toEqual({ form: "<login.unreachable>" });
    expect(accountErrors(new ApiError(403, { code: "demo" }), t)).toEqual({ form: "<demo.refused>" });
    expect(accountErrors(new ApiError(500), t)).toEqual({ form: "<signup.error.failed>" });
  });
});
