// Late 2014 Mac mini. Units in mm. Select a part, render F6, export STL.
part = "module"; // [module,fit_test,assembly]
bay = 37.5;       // clear distance at the guide faces
separator = 22;   // two outside cheeks meet to equal one middle spacer
wall = separator/2;
pitch = bay + separator;
width = 2*pitch;
seat = 16;
tip = 76;
$fn = 32;

// Rounded vertical edges with a flat printable bottom.
module pad(x,y,w,d,z,h,r=2) {
    translate([x+r,y+r,z])
        linear_extrude(h) hull()
            for(a=[0,w-2*r], b=[0,d-2*r]) translate([a,b]) circle(r=r);
}
// Each fin has a long flared foot, straight bearing face and eased entry.
module guide(x,w,y) {
    hull() {
        pad(x,y-24,w,48,seat-2,2,3);
        pad(x,y-13,w,26,tip-9,1,3);
    }
    hull() {
        pad(x,y-13,w,26,tip-9,1,3);
        pad(x+2,y-10,w-4,20,tip-2,2,2);
    }
}
module crossbar(y,w) { pad(0,y-12,w,24,0,seat,3); }
// Teardrop roof prints without internal support. Axis along module width.
module bolt_hole(y) {
    translate([-1,y,8]) rotate([90,0,90]) linear_extrude(width+2)
        hull() {
            circle(d=4.8);
            translate([0,3.35]) circle(r=0.08);
        }
}
module rack() {
    difference() {
        union() {
            for(x=[0,width-wall]) pad(x,0,wall,180,0,seat,3);
            for(y=[44,152]) {
                crossbar(y,width);
                pad(pitch-wall,y-24,separator,48,0,seat,3);
                for(xw=[[0,wall],[pitch-wall,separator],[width-wall,wall]])
                    guide(xw[0],xw[1],y);
            }
            // Low front bumper on each bay centreline. Ports face away.
            pad(0,0,width,10,0,seat,3);
            for(i=[0,1]) hull() {
                pad(pitch*(i+0.5)-10,0,20,8,seat-1,1);
                pad(pitch*(i+0.5)-8,1,16,6,seat+15,1);
            }
        }
        for(y=[78,108]) bolt_hole(y);
    }
}
module fit_test() {
    w=bay+2*wall;
    crossbar(24,w);
    for(x=[0,w-wall]) pad(x,0,wall,48,0,seat,3);
    for(x=[0,w-wall]) guide(x,wall,24);
}
if(part=="fit_test") fit_test();
else if(part=="assembly") for(i=[0:2]) translate([i*width,0,0]) rack();
else rack();
