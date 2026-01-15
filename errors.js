var util = require('util')

function RangeError (message, extra) {
  Error.captureStackTrace(this, this.constructor)
  this.name = this.constructor.name
  this.message = message
  this.extra = extra
}

util.inherits(RangeError, Error)

exports.RangeError = RangeError
