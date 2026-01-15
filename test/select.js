var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var schema = protobuf(fs.readFileSync(__dirname + '/select.proto'))

tape('select encode + decode', function (t) {
  var doc = {
    type: 1,
    value: {
      str_val: 'String'
    },
    sentinel: 23541
  }
  var b1 = schema.Select.encode(doc)
  var o1 = schema.Select.decode(b1)

  t.same(o1, doc)

  doc = {
    type: 2,
    value: {
      int_val: 2324
    },
    sentinel: 14214
  }

  b1 = schema.Select.encode(doc)
  o1 = schema.Select.decode(b1)

  t.same(o1, doc)

  t.end()
})

tape('nested select encode + decode', function (t) {
  var doc = {
    type: 1,
    value: {
      type: 2,
      value: {
        int_val: 30
      },
      sentinel: 45644
    }
  }

  var b1 = schema.NestSelect.encode(doc)
  var o1 = schema.NestSelect.decode(b1)

  t.same(o1, doc)

  doc = {
    type: 2,
    value: {
      int_val: 33
    }
  }

  b1 = schema.NestSelect.encode(doc)
  o1 = schema.NestSelect.decode(b1)

  t.same(o1, doc)

  t.end()
})

tape('select unknown field encode + decode', function (t) {
  var doc = {
    type: 5,
    value: {
      unknown: 'Field'
    },
    sentinel: 1195
  }
  var b1 = schema.Select.encode(doc)
  var o1 = schema.Select.decode(b1)

  t.same(o1.type, doc.type)
  t.same(o1.value, null, 'value is skipped')
  t.same(o1.sentinel, doc.sentinel, 'sentinel is safely parsed')

  var b2 = schema.Select.encode({type: doc.type, sentinel: doc.sentinel})
  t.same(b1, b2, 'value is not encoded at all')

  doc = {
    type: 3,
    value: {
      new_str: 'New version'
    },
    sentinel: 6589
  }

  b1 = schema.SelectV2.encode(doc)
  o1 = schema.Select.decode(b1)
  t.same(o1.type, doc.type)
  t.same(o1.value, null, 'value is skipped')
  t.same(o1.sentinel, doc.sentinel, 'sentinel is safely parsed')

  o1 = schema.SelectV2.decode(b1)

  t.same(o1.value, doc.value)

  t.end()
})
