const INVOICE_STORAGE_KEY = "totono-smr.document.v2";
const CUSTOMERS_STORAGE_KEY = "totono-smr.customers.v1";

const documentConfigs = {
  invoice: {
    title: "請求書",
    label: "INVOICE",
    prefix: "INV",
    noLabel: "請求書番号",
    issueLabel: "発行日",
    dueLabel: "支払期限",
    recipientLabel: "請求先",
    amountLabel: "ご請求金額",
    paymentTermsLabel: "支払条件",
    bankInfoLabel: "振込先",
    defaultPaymentTerms: "お支払期限までに下記口座へお振り込みください。",
  },
  estimate: {
    title: "見積書",
    label: "ESTIMATE",
    prefix: "EST",
    noLabel: "見積書番号",
    issueLabel: "発行日",
    dueLabel: "有効期限",
    recipientLabel: "提出先",
    amountLabel: "御見積金額",
    paymentTermsLabel: "見積条件",
    bankInfoLabel: "条件 / 補足",
    defaultPaymentTerms: "本見積の有効期限内にご発注ください。",
  },
  receipt: {
    title: "領収書",
    label: "RECEIPT",
    prefix: "RCT",
    noLabel: "領収書番号",
    issueLabel: "領収日",
    dueLabel: "取引日",
    recipientLabel: "宛名",
    amountLabel: "領収金額",
    paymentTermsLabel: "但し書き",
    bankInfoLabel: "受領方法",
    defaultPaymentTerms: "上記金額を正に領収いたしました。",
  },
};

const documentForm = document.querySelector("#invoiceForm");
const customerForm = document.querySelector("#customerForm");
const itemsEditor = document.querySelector("#itemsEditor");
const toast = document.querySelector("#toast");
const saveState = document.querySelector("#saveState");

const documentFields = [
  "invoiceNo",
  "subject",
  "issueDate",
  "dueDate",
  "recipientName",
  "recipientHonorific",
  "recipientAddress",
  "senderCompany",
  "senderName",
  "registrationNo",
  "senderAddress",
  "senderTel",
  "senderEmail",
  "taxRounding",
  "paymentTerms",
  "bankInfo",
  "notes",
];

const yenFormatter = new Intl.NumberFormat("ja-JP", {
  style: "currency",
  currency: "JPY",
  maximumFractionDigits: 0,
});

let invoice = loadInvoice() || sampleInvoice("invoice");
let customers = loadCustomers() || sampleCustomers();
let saveTimer = 0;
let toastTimer = 0;

renderAll();
saveInvoice();

documentForm.addEventListener("input", handleFieldInput);
documentForm.addEventListener("change", handleFieldInput);

itemsEditor.addEventListener("input", handleItemInput);
itemsEditor.addEventListener("change", handleItemInput);
itemsEditor.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-item]");
  if (!button) return;

  const index = Number(button.closest(".item-card")?.dataset.index);
  if (!Number.isInteger(index)) return;

  invoice.items.splice(index, 1);
  if (invoice.items.length === 0) invoice.items.push(blankItem());
  renderItemsEditor();
  renderPreview();
  scheduleSave();
});

document.querySelectorAll("[data-view-tab]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.viewTab));
});

document.querySelectorAll("[data-doc-type]").forEach((button) => {
  button.addEventListener("click", () => setDocumentType(button.dataset.docType));
});

document.querySelector("#addItem").addEventListener("click", () => {
  invoice.items.push(blankItem());
  renderItemsEditor();
  renderPreview();
  scheduleSave();
  itemsEditor.querySelector(".item-card:last-child input")?.focus();
});

document.querySelector("#resetSample").addEventListener("click", () => {
  invoice = sampleInvoice(invoice.documentType || "invoice");
  renderAll();
  saveInvoice();
  showToast("サンプルを読み込みました。");
});

document.querySelector("#clearForm").addEventListener("click", () => {
  if (!confirm("入力内容をクリアします。よろしいですか？")) return;
  invoice = blankInvoice(invoice.documentType || "invoice");
  renderAll();
  saveInvoice();
  showToast("入力内容をクリアしました。");
});

document.querySelector("#printInvoice").addEventListener("click", () => {
  showView("document", false);
  if (!validateForPrint()) return;
  renderPreview();
  saveInvoice();
  window.print();
});

window.addEventListener("beforeprint", () => {
  showView("document", false);
  renderPreview();
});

document.querySelector("#applyCustomer").addEventListener("click", () => {
  const id = document.querySelector("#customerSelect").value;
  const customer = customers.find((entry) => entry.id === id);
  if (!customer) {
    showToast("反映する顧客を選択してください。");
    return;
  }
  applyCustomerToInvoice(customer);
});

customerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveCustomerFromForm();
});

document.querySelector("#newCustomer").addEventListener("click", () => {
  renderCustomerForm();
  document.querySelector("#customerName").focus();
});

document.querySelector("#customerSearch").addEventListener("input", renderCustomerList);

document.querySelector("#customerList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-customer-action]");
  if (!button) return;

  const row = button.closest("[data-customer-id]");
  const customer = customers.find((entry) => entry.id === row?.dataset.customerId);
  if (!customer) return;

  const action = button.dataset.customerAction;
  if (action === "apply") {
    applyCustomerToInvoice(customer);
    showView("document");
    return;
  }

  if (action === "edit") {
    renderCustomerForm(customer);
    document.querySelector("#customerName").focus();
    return;
  }

  if (action === "delete") {
    if (!confirm(`${customer.name} を削除します。よろしいですか？`)) return;
    customers = customers.filter((entry) => entry.id !== customer.id);
    saveCustomers();
    renderCustomerForm();
    renderCustomerList();
    renderCustomerSelect();
    showToast("顧客を削除しました。");
  }
});

function renderAll() {
  renderDocumentCopy();
  renderDocumentTypeButtons();
  renderForm();
  renderCustomerSelect();
  renderItemsEditor();
  renderPreview();
  renderCustomerForm();
  renderCustomerList();
}

function showView(view, notify = true) {
  const documentView = document.querySelector("#documentView");
  const customersView = document.querySelector("#customersView");
  const isDocument = view === "document";

  documentView.hidden = !isDocument;
  customersView.hidden = isDocument;
  document.querySelector("#resetSample").hidden = !isDocument;
  document.querySelector("#clearForm").hidden = !isDocument;
  document.querySelector("#printInvoice").hidden = !isDocument;

  document.querySelectorAll("[data-view-tab]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.viewTab === view);
  });

  if (notify && view === "customers") renderCustomerList();
}

function setDocumentType(type) {
  if (!documentConfigs[type] || invoice.documentType === type) return;

  const previousType = invoice.documentType || "invoice";
  const previousTerms = documentConfigs[previousType].defaultPaymentTerms;
  invoice.documentType = type;

  if (!invoice.invoiceNo || isAutoDocumentNo(invoice.invoiceNo)) {
    invoice.invoiceNo = defaultDocumentNo(type);
  }

  if (!invoice.paymentTerms || invoice.paymentTerms === previousTerms) {
    invoice.paymentTerms = documentConfigs[type].defaultPaymentTerms;
  }

  if (!invoice.dueDate) {
    invoice.dueDate = defaultDueDate(type);
  }

  renderDocumentCopy();
  renderDocumentTypeButtons();
  renderForm();
  renderPreview();
  scheduleSave();
}

function handleFieldInput(event) {
  const field = event.target?.dataset?.field;
  if (!field) return;
  invoice[field] = event.target.value;
  event.target.classList.remove("is-invalid");
  renderPreview();
  scheduleSave();
}

function handleItemInput(event) {
  const field = event.target?.dataset?.itemField;
  if (!field) return;

  const card = event.target.closest(".item-card");
  const index = Number(card?.dataset.index);
  if (!Number.isInteger(index) || !invoice.items[index]) return;

  invoice.items[index][field] = event.target.value;
  renderPreview();
  scheduleSave();
}

function renderDocumentCopy() {
  const config = getDocumentConfig();
  setText("documentNoLabel", config.noLabel);
  setText("issueDateLabel", config.issueLabel);
  setText("dueDateLabel", config.dueLabel);
  setText("recipientSectionTitle", config.recipientLabel);
  setText("paymentTermsLabel", config.paymentTermsLabel);
  setText("bankInfoLabel", config.bankInfoLabel);
  setText("pDocumentLabel", config.label);
  setText("pTitle", config.title);
  setText("pNoLabel", config.noLabel);
  setText("pIssueLabel", config.issueLabel);
  setText("pDueLabel", config.dueLabel);
  setText("pRecipientLabel", config.recipientLabel);
  setText("pAmountLabel", config.amountLabel);
  setText("pBankInfoLabel", config.bankInfoLabel);
}

function renderDocumentTypeButtons() {
  document.querySelectorAll("[data-doc-type]").forEach((button) => {
    const active = button.dataset.docType === getDocumentType();
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function renderForm() {
  for (const field of documentFields) {
    const input = document.querySelector(`[data-field="${field}"]`);
    if (!input) continue;
    input.value = invoice[field] ?? "";
    input.classList.remove("is-invalid");
  }
}

function renderCustomerSelect() {
  const select = document.querySelector("#customerSelect");
  const selectedId = invoice.customerId || select.value;
  select.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "顧客を選択";
  select.append(placeholder);

  for (const customer of sortCustomers(customers)) {
    const option = document.createElement("option");
    option.value = customer.id;
    option.textContent = customer.contact
      ? `${customer.name} / ${customer.contact}`
      : customer.name;
    select.append(option);
  }

  if (customers.some((customer) => customer.id === selectedId)) {
    select.value = selectedId;
  }
}

function renderItemsEditor() {
  itemsEditor.replaceChildren();
  invoice.items.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "item-card";
    card.dataset.index = String(index);

    card.append(
      itemField("品目", "description", item.description, "text"),
      itemField("数量", "quantity", item.quantity, "number"),
      itemField("単位", "unit", item.unit, "text"),
      itemField("単価", "unitPrice", item.unitPrice, "number", "money-input"),
      taxField(item.taxRate),
      removeButton(index),
    );

    itemsEditor.append(card);
  });
}

function itemField(labelText, field, value, type, extraClass = "") {
  const label = document.createElement("label");
  label.className = "item-field";

  const labelSpan = document.createElement("span");
  labelSpan.className = "item-label";
  labelSpan.textContent = labelText;

  const input = document.createElement("input");
  input.dataset.itemField = field;
  input.value = value ?? "";
  input.type = type;
  input.autocomplete = "off";
  if (type === "number") {
    input.inputMode = "decimal";
    input.step = field === "quantity" ? "0.01" : "1";
  }
  if (extraClass) input.classList.add(extraClass);

  label.append(labelSpan, input);
  return label;
}

function taxField(value) {
  const label = document.createElement("label");
  label.className = "item-field";

  const labelSpan = document.createElement("span");
  labelSpan.className = "item-label";
  labelSpan.textContent = "税率";

  const select = document.createElement("select");
  select.dataset.itemField = "taxRate";

  for (const optionValue of ["10", "8", "0"]) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = optionValue === "0" ? "0%" : `${optionValue}%`;
    select.append(option);
  }
  select.value = String(value ?? "10");

  label.append(labelSpan, select);
  return label;
}

function removeButton(index) {
  const button = document.createElement("button");
  button.className = "icon-button";
  button.type = "button";
  button.dataset.removeItem = String(index);
  button.ariaLabel = "明細行を削除";
  button.textContent = "×";
  return button;
}

function renderPreview() {
  const totals = calculateTotals(invoice.items, invoice.taxRounding);

  setText("pInvoiceNo", invoice.invoiceNo);
  setText("pIssueDate", formatDate(invoice.issueDate));
  setText("pDueDate", formatDate(invoice.dueDate));
  setText("pRecipientName", invoice.recipientName);
  setText("pRecipientHonorific", invoice.recipientHonorific);
  setText("pRecipientAddress", invoice.recipientAddress);
  setText("pSenderCompany", invoice.senderCompany);
  setText("pSenderName", invoice.senderName);
  setText("pSenderAddress", invoice.senderAddress);
  setText("pSenderContact", senderContact());
  setText("pRegistrationNo", registrationText());
  setText("pSubject", invoice.subject);
  setText("pGrandTotal", formatYen(totals.grandTotal));
  setText("pGrandTotalBottom", formatYen(totals.grandTotal));
  setText("pSubtotal", formatYen(totals.subtotal));
  setText("pTaxTotal", formatYen(totals.taxTotal));
  setText("pBankInfo", invoice.bankInfo);
  setText("pNotes", invoice.notes);
  setText("pPaymentTerms", invoice.paymentTerms);

  renderPreviewItems(totals.lines);
  renderTaxBreakdown(totals.breakdown);
}

function renderPreviewItems(lines) {
  const tbody = document.querySelector("#pItems");
  tbody.replaceChildren();

  const visibleLines = lines.length > 0 ? lines : [blankLine()];
  const fillerCount = Math.max(0, 5 - visibleLines.length);

  for (const line of visibleLines) {
    const row = document.createElement("tr");
    appendCell(row, line.description || "");
    appendCell(row, formatQuantity(line.quantity));
    appendCell(row, line.unit || "");
    appendCell(row, formatYen(line.unitPrice));
    appendCell(row, `${line.taxRate}%`);
    appendCell(row, formatYen(line.amount));
    tbody.append(row);
  }

  for (let index = 0; index < fillerCount; index += 1) {
    const row = document.createElement("tr");
    for (let column = 0; column < 6; column += 1) appendCell(row, "");
    tbody.append(row);
  }
}

function renderTaxBreakdown(breakdown) {
  const container = document.querySelector("#pTaxBreakdown");
  container.replaceChildren();

  for (const row of breakdown) {
    const line = document.createElement("div");
    const label = document.createElement("span");
    const value = document.createElement("span");
    label.textContent = `${row.rate}%対象 ${formatYen(row.base)}`;
    value.textContent = `消費税 ${formatYen(row.tax)}`;
    line.append(label, value);
    container.append(line);
  }

  if (breakdown.length === 0) {
    const line = document.createElement("div");
    line.textContent = "税区分なし";
    container.append(line);
  }
}

function appendCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  row.append(cell);
}

function renderCustomerForm(customer = blankCustomer()) {
  document.querySelector("#customerFormTitle").textContent = customer.id
    ? "顧客編集"
    : "顧客登録";

  customerForm.querySelectorAll("[data-customer-field]").forEach((input) => {
    const field = input.dataset.customerField;
    input.value = customer[field] ?? "";
    input.classList.remove("is-invalid");
  });
}

function saveCustomerFromForm() {
  const customer = readCustomerForm();
  const nameInput = document.querySelector("#customerName");

  if (!customer.name.trim()) {
    nameInput.classList.add("is-invalid");
    nameInput.focus();
    showToast("顧客名を入力してください。");
    return;
  }

  const now = new Date().toISOString();
  const existingIndex = customers.findIndex((entry) => entry.id === customer.id);
  if (existingIndex >= 0) {
    customers[existingIndex] = {
      ...customers[existingIndex],
      ...customer,
      updatedAt: now,
    };
  } else {
    customers.unshift({
      ...customer,
      id: createId("cus"),
      createdAt: now,
      updatedAt: now,
    });
  }

  saveCustomers();
  renderCustomerForm();
  renderCustomerList();
  renderCustomerSelect();
  showToast("顧客を保存しました。");
}

function readCustomerForm() {
  const customer = blankCustomer();
  customerForm.querySelectorAll("[data-customer-field]").forEach((input) => {
    customer[input.dataset.customerField] = input.value.trim();
  });
  return customer;
}

function renderCustomerList() {
  const list = document.querySelector("#customerList");
  const count = document.querySelector("#customerCount");
  const query = document.querySelector("#customerSearch").value.trim().toLowerCase();

  const filtered = sortCustomers(customers).filter((customer) =>
    customerSearchText(customer).includes(query),
  );

  count.textContent = `${filtered.length}件`;
  list.replaceChildren();

  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = query
      ? "該当する顧客がありません。"
      : "顧客を登録すると、帳票の宛名へすぐ反映できます。";
    list.append(empty);
    return;
  }

  for (const customer of filtered) {
    list.append(customerRow(customer));
  }
}

function customerRow(customer) {
  const row = document.createElement("article");
  row.className = "customer-row";
  row.dataset.customerId = customer.id;

  const main = document.createElement("div");
  main.className = "customer-main";

  const name = document.createElement("p");
  name.className = "customer-name";
  const strong = document.createElement("strong");
  strong.textContent = customer.name;
  const honorific = document.createElement("span");
  honorific.textContent = customer.honorific || "";
  name.append(strong, honorific);

  const detail = document.createElement("p");
  detail.className = "customer-detail";
  detail.textContent = [
    customer.department,
    customer.contact && `担当: ${customer.contact}`,
    customer.address,
    contactLine(customer),
  ]
    .filter(Boolean)
    .join("\n");

  main.append(name, detail);

  const actions = document.createElement("div");
  actions.className = "customer-actions";
  actions.append(
    customerActionButton("反映", "apply", "primary"),
    customerActionButton("編集", "edit"),
    customerActionButton("削除", "delete", "danger"),
  );

  row.append(main, actions);
  return row;
}

function customerActionButton(label, action, tone = "") {
  const button = document.createElement("button");
  button.className = `mini-button ${tone}`.trim();
  button.type = "button";
  button.dataset.customerAction = action;
  button.textContent = label;
  return button;
}

function applyCustomerToInvoice(customer) {
  invoice.customerId = customer.id;
  invoice.recipientName =
    customer.contact && customer.honorific === "様"
      ? `${customer.name} ${customer.contact}`
      : customer.name;
  invoice.recipientHonorific = customer.honorific || "";
  invoice.recipientAddress = [customer.address, customer.department].filter(Boolean).join("\n");

  renderForm();
  renderCustomerSelect();
  renderPreview();
  scheduleSave();
  showToast("顧客情報を帳票に反映しました。");
}

function calculateTotals(items, roundingMethod = "round") {
  const lines = [];
  const groups = new Map();

  for (const item of items) {
    const description = (item.description || "").trim();
    const quantity = toNumber(item.quantity);
    const unitPrice = toNumber(item.unitPrice);
    const taxRate = toNumber(item.taxRate);
    const amount = roundMoney(quantity * unitPrice);

    if (!description && quantity === 0 && unitPrice === 0) continue;

    lines.push({
      description,
      quantity,
      unit: item.unit || "",
      unitPrice,
      taxRate,
      amount,
    });

    if (!groups.has(taxRate)) groups.set(taxRate, { rate: taxRate, base: 0, tax: 0 });
    groups.get(taxRate).base += amount;
  }

  const breakdown = Array.from(groups.values())
    .sort((a, b) => b.rate - a.rate)
    .map((group) => ({
      ...group,
      tax: applyRounding((group.base * group.rate) / 100, roundingMethod),
    }));

  const subtotal = breakdown.reduce((sum, row) => sum + row.base, 0);
  const taxTotal = breakdown.reduce((sum, row) => sum + row.tax, 0);

  return {
    lines,
    breakdown,
    subtotal,
    taxTotal,
    grandTotal: subtotal + taxTotal,
  };
}

function validateForPrint() {
  const required = ["invoiceNo", "recipientName", "senderCompany"];
  let firstInvalid = null;

  for (const field of required) {
    const input = document.querySelector(`[data-field="${field}"]`);
    const value = (invoice[field] || "").trim();
    input?.classList.toggle("is-invalid", !value);
    if (!value && !firstInvalid) firstInvalid = input;
  }

  const totals = calculateTotals(invoice.items, invoice.taxRounding);
  if (totals.lines.length === 0) {
    showToast("明細を1行以上入力してください。");
    itemsEditor.querySelector("input")?.focus();
    return false;
  }

  if (firstInvalid) {
    showToast("番号、宛名、発行元を確認してください。");
    firstInvalid.focus();
    return false;
  }

  return true;
}

function getDocumentType() {
  return documentConfigs[invoice.documentType] ? invoice.documentType : "invoice";
}

function getDocumentConfig() {
  return documentConfigs[getDocumentType()];
}

function defaultDocumentNo(type) {
  const config = documentConfigs[type] || documentConfigs.invoice;
  return `${config.prefix}-${compactDate(new Date())}-001`;
}

function defaultDueDate(type) {
  if (type === "receipt") return isoDate(new Date());
  return isoDate(addDays(new Date(), type === "estimate" ? 30 : 14));
}

function isAutoDocumentNo(value) {
  return /^(INV|EST|RCT)-\d{8}-\d{3}$/.test(value);
}

function senderContact() {
  return [invoice.senderTel && `TEL ${invoice.senderTel}`, invoice.senderEmail]
    .filter(Boolean)
    .join(" / ");
}

function registrationText() {
  return invoice.registrationNo ? `登録番号 ${invoice.registrationNo}` : "";
}

function contactLine(customer) {
  return [customer.tel && `TEL ${customer.tel}`, customer.email].filter(Boolean).join(" / ");
}

function customerSearchText(customer) {
  return [
    customer.name,
    customer.honorific,
    customer.department,
    customer.contact,
    customer.address,
    customer.tel,
    customer.email,
    customer.memo,
  ]
    .join(" ")
    .toLowerCase();
}

function sortCustomers(entries) {
  return [...entries].sort((a, b) => {
    const aTime = Date.parse(a.updatedAt || a.createdAt || "") || 0;
    const bTime = Date.parse(b.updatedAt || b.createdAt || "") || 0;
    return bTime - aTime || a.name.localeCompare(b.name, "ja");
  });
}

function blankLine() {
  return {
    description: "",
    quantity: 0,
    unit: "",
    unitPrice: 0,
    taxRate: 10,
    amount: 0,
  };
}

function blankItem() {
  return {
    description: "",
    quantity: "",
    unit: "式",
    unitPrice: "",
    taxRate: "10",
  };
}

function blankCustomer() {
  return {
    id: "",
    name: "",
    honorific: "御中",
    department: "",
    contact: "",
    address: "",
    tel: "",
    email: "",
    memo: "",
  };
}

function sampleInvoice(type = "invoice") {
  const config = documentConfigs[type] || documentConfigs.invoice;
  return {
    documentType: type,
    invoiceNo: defaultDocumentNo(type),
    customerId: "",
    subject: "Webサイト制作費",
    issueDate: isoDate(new Date()),
    dueDate: defaultDueDate(type),
    recipientName: "株式会社サンプル",
    recipientHonorific: "御中",
    recipientAddress: "〒100-0001\n東京都千代田区千代田1-1",
    senderCompany: "Totonou Studio",
    senderName: "山田 太郎",
    registrationNo: "T1234567890123",
    senderAddress: "〒150-0001\n東京都渋谷区神宮前1-2-3",
    senderTel: "03-1234-5678",
    senderEmail: "hello@example.com",
    taxRounding: "round",
    paymentTerms: config.defaultPaymentTerms,
    bankInfo:
      type === "receipt"
        ? "銀行振込にて受領"
        : "みずほ銀行 渋谷支店\n普通 1234567\nトトノウスタジオ ヤマダタロウ",
    notes:
      type === "receipt"
        ? "本書は電子発行の領収書です。"
        : "振込手数料は貴社にてご負担をお願いいたします。",
    items: [
      {
        description: "要件整理・情報設計",
        quantity: "1",
        unit: "式",
        unitPrice: "120000",
        taxRate: "10",
      },
      {
        description: "UIデザイン制作",
        quantity: "1",
        unit: "式",
        unitPrice: "180000",
        taxRate: "10",
      },
      {
        description: "フロントエンド実装",
        quantity: "1",
        unit: "式",
        unitPrice: "240000",
        taxRate: "10",
      },
    ],
  };
}

function blankInvoice(type = "invoice") {
  const config = documentConfigs[type] || documentConfigs.invoice;
  return {
    documentType: type,
    invoiceNo: defaultDocumentNo(type),
    customerId: "",
    subject: "",
    issueDate: isoDate(new Date()),
    dueDate: defaultDueDate(type),
    recipientName: "",
    recipientHonorific: "御中",
    recipientAddress: "",
    senderCompany: "",
    senderName: "",
    registrationNo: "",
    senderAddress: "",
    senderTel: "",
    senderEmail: "",
    taxRounding: "round",
    paymentTerms: config.defaultPaymentTerms,
    bankInfo: "",
    notes: "",
    items: [blankItem()],
  };
}

function sampleCustomers() {
  const now = new Date().toISOString();
  return [
    {
      id: createId("cus"),
      name: "株式会社サンプル",
      honorific: "御中",
      department: "制作部",
      contact: "佐藤 花子",
      address: "〒100-0001\n東京都千代田区千代田1-1",
      tel: "03-1111-2222",
      email: "sample@example.com",
      memo: "月末締め翌月末払い",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId("cus"),
      name: "田中 太郎",
      honorific: "様",
      department: "",
      contact: "",
      address: "〒530-0001\n大阪府大阪市北区梅田1-1-1",
      tel: "06-1234-5678",
      email: "tanaka@example.com",
      memo: "",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function setText(id, value) {
  const element = document.querySelector(`#${id}`);
  if (!element) return;
  element.textContent = value || "";
}

function formatYen(value) {
  return yenFormatter.format(roundMoney(value));
}

function formatQuantity(value) {
  const number = toNumber(value);
  if (Number.isInteger(number)) return String(number);
  return number.toLocaleString("ja-JP", { maximumFractionDigits: 2 });
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const number = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(number) ? number : 0;
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function applyRounding(value, method) {
  if (method === "floor") return Math.floor(value);
  if (method === "ceil") return Math.ceil(value);
  return Math.round(value);
}

function isoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function compactDate(date) {
  return isoDate(date).replaceAll("-", "");
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function scheduleSave() {
  saveState.textContent = "保存中";
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveInvoice, 220);
}

function saveInvoice() {
  try {
    localStorage.setItem(INVOICE_STORAGE_KEY, JSON.stringify(invoice));
    saveState.textContent = "保存済み";
  } catch {
    saveState.textContent = "未保存";
  }
}

function saveCustomers() {
  try {
    localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
  } catch {
    showToast("顧客データを保存できませんでした。");
  }
}

function loadInvoice() {
  try {
    const raw =
      localStorage.getItem(INVOICE_STORAGE_KEY) ||
      localStorage.getItem("totono-smr.invoice.v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;
    const type = documentConfigs[parsed.documentType] ? parsed.documentType : "invoice";
    return {
      ...blankInvoice(type),
      ...parsed,
      documentType: type,
      items: parsed.items.length > 0 ? parsed.items : [blankItem()],
    };
  } catch {
    return null;
  }
}

function loadCustomers() {
  try {
    const raw = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((customer) => ({ ...blankCustomer(), ...customer }));
  } catch {
    return null;
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2600);
}
