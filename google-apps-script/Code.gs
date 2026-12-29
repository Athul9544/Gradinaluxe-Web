/* Gradina - automatic order logger + order sync for Google Sheets
   Setup: Google Sheet > Extensions > Apps Script > replace Code.gs
   Then: Deploy > New deployment > Web app
     Execute as: Me
     Who has access: Anyone
   Copy the Web app URL into GOOGLE_SHEET_WEBAPP_URL on Vercel (and set GOOGLE_SHEET_TOKEN if you set TOKEN below).
   After editing this script, choose "Manage deployments" > Edit > New version so changes go live. */

var SHEET_NAME = 'Orders';
var TOKEN = ''; // optional: must match GOOGLE_SHEET_TOKEN in Vercel

var HEADERS = [
  'Timestamp',
  'Order ID',
  'Payment Method',
  'Payment Status',
  'Payment ID',
  'Customer Name',
  'Phone',
  'Email',
  'Address',
  'Items',
  'Subtotal (INR)',
  'Shipping (INR)',
  'Total (INR)',
  'Shiprocket Order ID',
  'Shipment ID',
  'AWB Code',
  'Courier',
  'Shipping Note',
  'Customer Note',
  'Order Status'
];

function ensureSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else {
    var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
    var existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    // Make sure the Order Status column exists on sheets created before this update
    if (existing.indexOf('Order Status') === -1) {
      sheet.getRange(1, HEADERS.length).setValue('Order Status').setFontWeight('bold');
    }
  }
  return sheet;
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    if (TOKEN && payload.token !== TOKEN) {
      return json_({ ok: false, error: 'Invalid token' });
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sheet = ensureSheet_();

      if (payload.action === 'updateStatus') {
        var statusCol = findCol_(sheet, 'Order Status');
        var idCol = findCol_(sheet, 'Order ID');
        var lastRow = sheet.getLastRow();
        if (lastRow < 2) return json_({ ok: true, updated: 0 });
        var ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
        var targetId = String(payload.orderId || '').trim();
        var changed = 0;
        for (var i = ids.length - 1; i >= 0; i--) {
          if (String(ids[i][0]).trim() === targetId) {
            sheet.getRange(i + 2, statusCol).setValue(String(payload.status || ''));
            changed++;
          }
        }
        return json_({ ok: true, updated: changed });
      }

      sheet.appendRow(buildRow_(payload));
      return json_({ ok: true });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (params.action === 'list') {
      if (TOKEN && params.token !== TOKEN) {
        return json_({ ok: false, error: 'Invalid token' });
      }
      var sheet = ensureSheet_();
      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      if (lastRow < 2 || lastCol < 1) return json_({ ok: true, orders: [] });
      var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
      var headers = values[0];
      var orders = [];
      for (var r = 1; r < values.length; r++) {
        var row = values[r];
        var hasData = false;
        var obj = {};
        for (var c = 0; c < headers.length; c++) {
          var key = String(headers[c] || '').trim();
          if (!key) continue;
          var val = row[c];
          if (val instanceof Date) val = val.toISOString();
          if (val !== '' && val !== null) hasData = true;
          obj[key] = val;
        }
        if (hasData) {
          obj.id = obj['Order ID'] || '';
          obj.date = obj['Timestamp'] || '';
          obj.orderId = obj.id;
          obj.status = obj['Order Status'] || '';
          obj.paymentMethod = obj['Payment Method'] || '';
          obj.paymentStatus = obj['Payment Status'] || '';
          obj.paymentId = obj['Payment ID'] || '';
          obj.total = obj['Total (INR)'] !== '' ? Number(obj['Total (INR)']) : '';
          obj.subtotal = obj['Subtotal (INR)'] !== '' ? Number(obj['Subtotal (INR)']) : '';
          obj.shipping = obj['Shipping (INR)'] !== '' ? Number(obj['Shipping (INR)']) : '';
          obj.awbCode = obj['AWB Code'] || '';
          obj.courierName = obj['Courier'] || '';
          obj.note = obj['Customer Note'] || '';
          obj.customer = {
            name: obj['Customer Name'] || '',
            phone: String(obj['Phone'] || ''),
            email: obj['Email'] || '',
            address: obj['Address'] || ''
          };
          obj.items = obj['Items'] || '';
          orders.push(obj);
        }
      }
      orders.reverse(); // newest first
      return json_({ ok: true, orders: orders });
    }
    return json_({ ok: true, service: 'Gradina order logger' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function findCol_(sheet, name) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim() === name) return i + 1;
  }
  var newCol = lastCol + 1;
  sheet.getRange(1, newCol).setValue(name).setFontWeight('bold');
  return newCol;
}

function buildRow_(d) {
  var c = d.customer || {};
  var t = d.totals || {};
  var s = d.shipment || {};
  var addr = [c.address1, c.address2, c.city, c.state, c.pincode]
    .filter(function (v) { return v !== undefined && v !== null && String(v).trim() !== ''; })
    .join(', ');
  var items = (d.items || []).map(function (i) {
    return i.name + ' x ' + i.qty + ' (Rs ' + i.price + ')';
  }).join(' | ');
  var defaultStatus = (d.paymentMethod === 'cod' || d.paymentStatus === 'COD') ? 'pending' : 'paid';
  return [
    d.createdAt || new Date().toISOString(),
    d.orderId || '',
    d.paymentMethod || '',
    d.paymentStatus || '',
    d.paymentId || '',
    c.name || '',
    c.phone || '',
    c.email || '',
    addr,
    items,
    t.subtotal != null ? t.subtotal : '',
    t.shipping != null ? t.shipping : '',
    t.total != null ? t.total : '',
    s.shiprocketOrderId || '',
    s.shipmentId || '',
    s.awbCode || '',
    s.courierName || '',
    s.warning || '',
    c.note || '',
    d.orderStatus || defaultStatus
  ];
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
