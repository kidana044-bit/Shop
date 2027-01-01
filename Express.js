const express = require('express');

function startExpressServer(port, chalk) {
   ///////////////// Express //////////////
   const path = require('path');
   const app = express();
 
   app.use(express.static('public')); 
   app.use(express.json());
   app.use(express.urlencoded({ extended: true }));

   const listenPort = Number(process.env.SERVER_PORT || process.env.PORT || port);
   app.listen(listenPort, '0.0.0.0', () => {
       console.log(`Server is running on 0.0.0.0:${listenPort}`);
   });
   return app
}

module.exports = startExpressServer;