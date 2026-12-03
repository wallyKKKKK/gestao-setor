const rows=[];
    exports.supabase={from(table){const conditions=[]; let offset=0, limit=50;
      return {select(){return this},order(){return this},abortSignal(){return this},
        gte(k,v){conditions.push(r=>r[k]>=v);return this},lt(k,v){conditions.push(r=>r[k]<v);return this},lte(k,v){conditions.push(r=>r[k]<=v);return this},
        eq(k,v){conditions.push(r=>r[k]===v);return this},ilike(k,v){conditions.push(r=>r[k].toLowerCase().includes(v.slice(1,-1).toLowerCase()));return this},
        range(start,end){offset=start;limit=end-start+1;return this},limit(n){limit=n;return this},
        insert(value){window.lastInsert=value;const items=Array.isArray(value)?value:[value];if(items.some(item=>item.import_fingerprint&&rows.some(r=>r.import_fingerprint===item.import_fingerprint&&r.import_row===item.import_row)))return Promise.resolve({error:{code:'23505'}});for(const item of items)rows.unshift({...item,id:String(rows.length+1),created_by_name:'Maria Teste',sector:'Compras',created_at:new Date().toISOString(),missing:item.requested-item.confirmed,product_search:item.product_name+' '+item.product_code+' '+item.product_ean});return Promise.resolve({error:null})},
        then(resolve,reject){const data=(table==='reallocation_products'?[{id:'sku1',description:'Sabonete teste',erp_code:'1001',ean:'7890000000000',search_text:'SABONETE TESTE 1001 7890000000000'}]:rows).filter(r=>conditions.every(test=>test(r)));return Promise.resolve({data:data.slice(offset,offset+limit),count:data.length,error:null}).then(resolve,reject)}
      }}};