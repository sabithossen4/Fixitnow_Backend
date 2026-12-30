import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const load = (file) =>
  JSON.parse(
    readFileSync(new URL("../postman/" + file, import.meta.url), "utf8"),
  );
const collection = load("FixItNow.postman_collection.json");
const environment = load("Local.postman_environment.json");
const values = Object.fromEntries(
  environment.values.map((v) => [v.key, v.value]),
);
for (const item of environment.values.filter((v) => v.type === "secret"))
  assert.equal(item.value, "");
const run = randomUUID();
Object.assign(values, {
  adminPassword: process.env.ADMIN_PASSWORD,
  adminEmail: process.env.ADMIN_EMAIL,
  baseUrl: "http://localhost:" + (process.env.PORT || 5000),
  customerEmail: "customer-" + run + "@example.org",
  technicianEmail: "tech-" + run + "@example.org",
  customerPassword: randomUUID(),
  technicianPassword: randomUUID(),
  startTime: new Date(Date.now() + 86400000).toISOString(),
  endTime: new Date(Date.now() + 90000000).toISOString(),
  $timestamp: Date.now(),
});
const fill = (text) =>
  text.replace(/{{([^}]+)}}/g, (_, key) => {
    assert.ok(values[key], "Missing " + key);
    return values[key];
  });
let passed = 0;
const endpoints = new Set();
for (const folder of collection.item) {
  for (const item of folder.item) {
    const { request: r } = item;
    const method = r.method;
    const path = r.url.raw
      .split("?")[0]
      .replace("{{baseUrl}}", "")
      .replace(/{{\w+}}/g, ":id");
    endpoints.add(method + " " + path);
    for (const example of item.response) JSON.parse(example.body);
    if (Number(folder.name.slice(0, 2)) > 6) continue;
    const headers = { "content-type": "application/json" };
    if (r.auth)
      headers.authorization = "Bearer " + fill(r.auth.bearer[0].value);
    const response = await fetch(fill(r.url.raw), {
      method,
      headers,
      body: r.body ? fill(r.body.raw) : undefined,
    });
    assert.equal(
      response.status,
      item.response[0].code,
      item.name + " returned " + response.status,
    );
    const json = await response.json();
    assert.equal(json.success, true);
    for (const line of item.event[0].script.exec) {
      const match = line.match(
        /pm.environment.set\("([^"]+)", result.data.(\w+)\)/,
      );
      if (match) values[match[1]] = json.data[match[2]];
    }
    passed++;
  }
}
console.log(
  passed +
    " Postman requests replayed over HTTP; " +
    endpoints.size +
    " distinct documented routes",
);
