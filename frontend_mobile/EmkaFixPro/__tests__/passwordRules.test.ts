import { PASSWORD_RULES } from "../src/passwordRules";

const person = { first_name: "Salma", last_name: "Khelifi", email: "salma.k@test.com" };
const met = (password: string) => PASSWORD_RULES.filter((rule) => rule.met({ ...person, password })).map((rule) => rule.key);

describe("password rules", () => {
  it("are all met by a good password", () => {
    expect(met("Xk9-maintenance-77")).toHaveLength(3);
  });

  it("want 8 characters", () => {
    expect(met("Ab-12")).not.toContain("signup.rule_length");
  });

  it("refuse digits only", () => {
    expect(met("12345678")).not.toContain("signup.rule_not_numeric");
  });

  it("refuse the person's name or email", () => {
    expect(met("khelifi-2026")).not.toContain("signup.rule_not_name");
    expect(met("SALMA.K-2026")).not.toContain("signup.rule_not_name");
  });

  it("are not met by an empty password", () => {
    expect(met("")).toEqual([]);
  });
});
