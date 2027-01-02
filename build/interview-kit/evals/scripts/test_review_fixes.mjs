import assert from "node:assert/strict";
import {existsSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {test} from "node:test";
import vm from "node:vm";
import {check} from "./check_spec.mjs";
import {APPROVAL, SCRIPTS, firstQuestion, inFolder, plain, script, scriptOf, spec, writeJson} from "./spec_fixture.mjs";

const {approvedPlanErrors, compensationError, validateSpec} = await import(path.join(SCRIPTS, "generate_interview_kit.mjs"));
const {approvalErrors} = await import(path.join(SCRIPTS, "review_plan.mjs"));
const {validateEmbeddedSpec} = await import(path.join(SCRIPTS, "validate_interview_kit.mjs"));

function generate(folder, value, approved = value) {
  const [source, approval, output] = ["spec.json", "approved.json", "helper.html"].map((name) => path.join(folder, name));
  writeJson(source, value);
  writeJson(approval, {...approved, approval: APPROVAL});
  return [script("generate_interview_kit.mjs", "--spec", source, "--approved", approval, "--output", output), output];
}

test("approval rejects another candidate or role, and a copy without them", () => {
  const approved = spec();
  assert.deepEqual(approvedPlanErrors(approved, spec()), []);
  for (const field of ["candidate", "role"]) {
    inFolder((folder) => {
      const [result, output] = generate(folder, {...approved, [field]: "Different"}, approved);
      assert.notEqual(result.status, 0);
      assert(result.stderr.includes(field));
      assert(!existsSync(output));
    });
    const missing = plain(approved);
    delete missing[field];
    assert(approvedPlanErrors(approved, missing).length, field);
  }
});

test("an original name passes the generator and the validator on an English page", () => {
  const value = {...spec(), candidate: "Иван Иванов", language: "en"};
  assert.deepEqual(check(value)[0], []);
  inFolder((folder) => {
    const [result, output] = generate(folder, value);
    assert.equal(result.status, 0, result.stderr);
    assert(readFileSync(output, "utf8").includes("Иван Иванов"));
    const checked = script("validate_interview_kit.mjs", output);
    assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  });
  for (const field of ["ask", "title"]) {
    const changed = plain(value);
    firstQuestion(changed)[field] = "Непереведённый текст";
    inFolder((folder) => {
      const [result, output] = generate(folder, changed);
      assert.notEqual(result.status, 0, field);
      assert.match(result.stderr, /Cyrillic/);
      assert(!existsSync(output));
    });
    assert(validateEmbeddedSpec(`const CONFIG=${JSON.stringify(changed)};`).length, field);
    assert(check(changed)[0].length, field);
  }
});

const withMinutes = (minutes) => {
  const value = spec();
  value.sections[0].minutes = minutes;
  return value;
};

test("the draft and the final spec reject the same invalid timeboxes", () => {
  for (const minutes of ["20m garbage", "0m", "-5m", "later", "", "1e2m", `${"9".repeat(400)}m`]) {
    const value = withMinutes(minutes);
    assert(approvalErrors(value).length, minutes);
    assert(check(value)[0].length, minutes);
    assert.throws(() => validateSpec(value), /timebox/, minutes);
  }
  for (const minutes of ["20m", "20", "20.0m", " 20 m "]) {
    const value = withMinutes(minutes);
    assert.deepEqual(approvalErrors(value), [], minutes);
    assert.deepEqual(check(value)[0], [], minutes);
    validateSpec(value);
  }
  const value = spec();
  const reserve = {...plain(value.sections[0]), id: "reserve", minutes: "if time"};
  Object.assign(reserve.questions[0], {id: "q2", index: "2.1"});
  value.sections.push(reserve);
  assert.deepEqual(approvalErrors(value), []);
  validateSpec(value);
});

test("pay terms in Russian and Ukrainian are refused", () => {
  for (const [text, hit] of [
    ["Платили 100 в час", "100 в час"],
    ["Просит 1 500 ₽ в час.", "500 ₽ в час"],
    ["100/час", "100/час"],
    ["Ставка в час обсуждалась", "Ставка в час"],
    ["ставки  в  час", "ставки  в  час"],
    ["Почасовая ставка", "Почасовая ставк"],
    ["Заработную плату обсудили", "Заработную плат"],
    ["ЗАРПЛАТА", "ЗАРПЛАТ"],
    ["Назвал оклад", "оклад"],
    ["Компенсационного пакета нет", "Компенсационного пакет"],
    ["Вилка по позиции", "Вилка по позици"],
    ["вилку зарплат", "вилку зарплат"],
    ["Просил 1500 руб. в час", "1500 руб. в час"],
    ["Платили 50 долларов за час", "50 долларов за час"],
    ["800 руб/ч", "800 руб/ч"],
    ["1,5 тысячи рублей в час", "1,5 тысячи рублей в час"],
    ["300 р. в час", "300 р. в час"],
    ["300 р/час", "300 р/час"],
    ["$50 за час", "50 за час"],
    ["$1,5 тыс. в час", "1,5 тыс. в час"],
    ["100k/hour", "100k/hour"],
    ["Почасовая оплата", "Почасовая оплат"],
    ["Очікувана зарплатня", "зарплат"],
    ["Платили 100 на годину", "100 на годину"],
    ["100 грн на годину", "100 грн на годину"],
    ["100 грн в час", "100 грн в час"],
    ["Просить 1,5 тис. гривень за годину", "1,5 тис. гривень за годину"],
    ["600 ₴/год", "600 ₴/год"],
    ["1,5 тис. грн/год", "1,5 тис. грн/год"],
    ["1,5 тисячі гривень на годину", "1,5 тисячі гривень на годину"],
    ["100 грн в годину", "100 грн в годину"],
    ["Ставка на годину обговорювалась", "Ставка на годину"],
    ["Погодинна ставка", "Погодинна ставк"],
    ["Заробітну плату обговорили", "Заробітну плат"],
    ["Компенсаційного пакета немає", "Компенсаційного пакет"],
    ["Вилка по позиції", "Вилка по позиці"],
  ]) assert.equal(compensationError({meta: text}), `remove compensation data (rates, salary, pay ranges): ${hit}`);
  for (const text of ["Дежурил 100 в часовом поясе", "Разбил 3 в части", "24 часа в сутки", "Вилка в Git",
    "1200 запросов в секунду", "яsalary", "1200 запитів на годину",
    "Перенёс 12 релизов в год", "Сделал 5 за час", "Зробив 5 за годину", "Экономия 75 тыс. руб/год", "24 години на добу", "100 долей в час",
    "Обрабатывал 10 тыс. в час", "Обробляв 10 тис. на годину", "Бюджет 75 тыс. грн/год", "Зустріч о 15:00 в годину пік"]) {
    assert.equal(compensationError({meta: text}), undefined, text);
  }
});

const warningsFor = (purpose, signal) => {
  const value = spec();
  const question = firstQuestion(value);
  question.purpose = purpose;
  question.positives[0] = signal;
  return check(value)[1];
};

test("the purpose warning compares words by their first five letters", () => {
  for (const [purpose, signal, isWarned] of [
    ["Decisions", "Names the decision", false],
    ["Decisions", "Says what was decided", true],
    ["Reasoning about gaps", "Names the gaps in monitoring", true],
    ["Internal tools", "Describes the interview", false],
  ]) assert.equal(warningsFor(purpose, signal).some((warning) => warning.includes("no signal shares")), isWarned, `${purpose}: ${signal}`);
});

test("the warning about 'and' also hits a noun pair with three words after it", () => {
  for (const [signal, isWarned] of [
    ["Names the cost and explains the trade-off", true],
    ["Gives precision and recall for escalations", true],
    ["Describes inputs and their outputs", false],
    ["Names the owner, the date, and the cost of delay", false],
    ["Tests and logs of the last release", false],
  ]) assert.equal(warningsFor("Decisions", signal).some((warning) => warning.includes("may join two clauses")), isWarned, signal);
});

const unescaped = (text) => text.replace(/&(lt|gt|quot|#39|amp);/g, (_, name) => ({lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&"})[name]);

const elements = (html, tag) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, "g"))]
  .map(([, attributes]) => Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, unescaped(value)])));

function renderScoresAndBackup(html) {
  const nodes = {scoreGrid: {innerHTML: ""}, embeddedState: {textContent: ""}};
  const querySelector = (selector) => nodes[selector.slice(1)] ?? null;
  const copy = {
    querySelector,
    get outerHTML() {
      return `<main>${nodes.scoreGrid.innerHTML}</main><script type="application/json" id="embeddedState">${nodes.embeddedState.textContent}</script>`;
    },
  };
  const context = vm.createContext({document: {addEventListener() {}, querySelector, documentElement: {cloneNode: () => copy}}, setTimeout() {}, clearTimeout() {}});
  vm.runInContext(scriptOf(html), context);
  const first = vm.runInContext("renderScores();state.scores.ownership='Strong';$('#scoreGrid').innerHTML", context);
  vm.runInContext("buildSavedHtml()", context);
  const saved = JSON.parse(nodes.embeddedState.textContent);
  const inBackup = nodes.scoreGrid.innerHTML;
  return {first, saved, inBackup, reloaded: vm.runInContext("renderScores();$('#scoreGrid').innerHTML", context)};
}

test("score labels are unique and keep their storage keys after a backup", () => {
  const value = {...spec(), scoreDimensions: [{key: "ownership", label: "Ownership"}, {key: 'depth<&"', label: "Runtime depth"}]};
  inFolder((folder) => {
    const [result, output] = generate(folder, value);
    assert.equal(result.status, 0, result.stderr);
    const {first, saved, inBackup, reloaded} = renderScoresAndBackup(readFileSync(output, "utf8"));
    assert.equal(saved.state.scores.ownership, "Strong", "the backup keeps the score");
    assert.equal(inBackup, "", "the backup clears the derived markup");
    assert.equal(reloaded, first, "the restored markup is the same");
    const selects = elements(first, "select");
    assert.equal(selects.length, 2);
    const ids = selects.map(({id}) => id);
    assert(ids.every(Boolean));
    assert.equal(new Set(ids).size, 2);
    assert.deepEqual(elements(first, "label").map((label) => label.for), ids);
    assert.deepEqual(selects.map((select) => select["data-score"]), value.scoreDimensions.map(({key}) => key));
  });
});

test("the text of a plan reaches the page as it is, also with the signs of a replacement", () => {
  const value = {...spec(), outOfScope: ["Saves $75K, $& and $' and $` and $1"]};
  inFolder((folder) => {
    const [result, output] = generate(folder, value);
    assert.equal(result.status, 0, result.stderr);
    assert(readFileSync(output, "utf8").includes(JSON.stringify(value.outOfScope).replaceAll("&", "\\u0026")));
  });
});

test("the validator names a syntax error in the script of a page", () => {
  inFolder((folder) => {
    const [, output] = generate(folder, spec());
    writeFileSync(output, readFileSync(output, "utf8").replace("function renderProfile(){", "function renderProfile({"));
    const {status, stdout} = script("validate_interview_kit.mjs", output);
    assert.equal(status, 1);
    assert.match(stdout, /- embedded JavaScript failed syntax check: embedded\.js:\d+[\s\S]*SyntaxError/);
  });
});

test("a day that is not in the calendar is refused", () => {
  validateSpec({...spec(), interviewDate: "2028-02-29"});
  for (const interviewDate of ["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-10"]) {
    assert.throws(() => validateSpec({...spec(), interviewDate}), /is not a real calendar date/, interviewDate);
  }
});
