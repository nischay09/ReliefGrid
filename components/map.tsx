'use client';
import {useEffect,useRef} from 'react';
import L from 'leaflet';
export default function ReliefMap({data}:{data:any}){
 const el=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!el.current)return;const map=L.map(el.current).setView([21.4,83.5],5);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:18}).addTo(map);
 const groups=[['Disasters',data.disasters??[],'#e34d4d'],['Relief camps',data.camps??[],'#178865'],['Warehouses',data.warehouses??[],'#3975c8']] as const;
 const overlays:Record<string,L.LayerGroup>={};for(const [name,rows,color] of groups){const layer=L.layerGroup();for(const r of rows){const c=name==='Disasters'?({Critical:'#b91c1c',High:'#e0533c',Moderate:'#d69d22',Low:'#8a9bac'} as Record<string,string>)[r.severity]??color:color;const marker=L.circleMarker([r.latitude,r.longitude],{radius:name==='Disasters'?9:6,color:'#fff',weight:2,fillColor:c,fillOpacity:1});const pop=document.createElement('div');const heading=document.createElement('strong');heading.textContent=r.name;pop.append(heading,document.createElement('br'),document.createTextNode(r.severity??(r.capacity?'Occupancy '+r.occupancy+'/'+r.capacity:r.location??name)));marker.bindPopup(pop);marker.addTo(layer);}layer.addTo(map);overlays[name]=layer;}L.control.layers({},overlays).addTo(map);return()=>{map.remove();};},[data]);return <div ref={el} className="w-full h-full"/>;
}
