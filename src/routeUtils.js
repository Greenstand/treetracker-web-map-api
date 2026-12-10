/*
 * Some utils for router/express
 */
const log = require("loglevel");
const HttpError = require("./HttpError");

/*
 * This is from the library https://github.com/Abazhenov/express-async-handler
 * Made some customization for our project. With this, we can throw Error from
 * the handler function or internal function call stack, and parse the error, 
 * send to the client with appropriate response (http error code & json body)
 *
 * USAGE: wrap the express handler with this function:
 *
 *  router.get("/xxx", handlerWrap(async (res, rep, next) => {
 *    ...
 *  }));
 *
 *  Then, add the errorHandler below to the express global error handler.
 *
 */
exports.handlerWrapper = fn =>
  function wrap(...args) {
    const fnReturn = fn(...args)
    const next = args[args.length-1]
    return Promise.resolve(fnReturn).catch(e => {
      next(e);
    })
  }

// json(), not send() with an object: the cache of /trees (express-lru)
// replaces send() and turns an object body into a Buffer.
exports.errorHandler = (err, req, res, next) => {
  log.warn("catch error:", err);
  if(err instanceof HttpError){
    res.status(err.code).json({
      code: err.code,
      message: err.message,
    });
  }else{
    // The details stay in the server log (above): an answer never carries
    // the text of an internal error.
    res.status(500).json({
      code: 500,
      message: "Unknown error",
    });
  }
};

