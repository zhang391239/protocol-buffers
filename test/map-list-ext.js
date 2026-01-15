var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var MapList = protobuf(fs.readFileSync(__dirname + '/map-list-ext.proto')).MapList

tape('map encode + decode', function (t) {
  var b1 = MapList.encode({})
  var o1 = MapList.decode(b1)

  t.same(o1, {data1: [], data2: {}})

  var data1 = [{1: false}, {2: true}]

  var b2 = MapList.encode({data1: data1})
  var o2 = MapList.decode(b2)

  t.same(o2.data1, data1)

  var data2 = {foo: [1, 2], bar: [3, 4]}
  var b3 = MapList.encode({data2: data2})
  var o3 = MapList.decode(b3)

  t.same(o3.data2, data2)

  t.end()
})
