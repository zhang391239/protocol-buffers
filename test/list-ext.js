var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var List = protobuf(fs.readFileSync(__dirname + '/list-ext.proto')).List

tape('map encode + decode', function (t) {
  var b1 = List.encode({})
  var o1 = List.decode(b1)

  t.same(o1, {data1: [], data2: [], data3: []})

  var dim1_1 = ['hello', 'world']
  var dim1_2 = ['foo', 'bar']

  var b2 = List.encode({data1: dim1_1})
  var o2 = List.decode(b2)

  t.same(o2.data1, dim1_1)

  var dim2_1 = [dim1_1, dim1_2]
  var b3 = List.encode({data2: dim2_1})
  var o3 = List.decode(b3)

  t.same(o3.data2, dim2_1)

  var dim3_1 = [dim2_1, []]
  var b4 = List.encode({data3: dim3_1})
  var o4 = List.decode(b4)

  t.same(o4.data3, dim3_1)

  t.end()
})
